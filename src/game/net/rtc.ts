/**
 * IRON DUST peer-to-peer transport (PeerJS + WebRTC DataChannels).
 *
 *  - The host opens a room and gets a SHORT 5-character code (e.g. "K7QM2").
 *  - A friend types that code (or opens the invite link) and is connected.
 *  - PeerJS Cloud is used only for the handshake (signaling). Game traffic goes
 *    straight between browsers.
 *
 * Every player link is ONE RTCPeerConnection carrying two channels:
 *   • reliable/ordered JSON  (PeerJS DataConnection)  → lobby, chat, events
 *   • unordered/no-retransmit binary (negotiated)       → 20 Hz movement snapshots
 */
import { Peer, type DataConnection, type PeerOptions } from "peerjs";
import type { Msg } from "./protocol";

/* ------------------------------------------------------------------ codes */
export const CODE_LEN = 5;
const ID_PREFIX = "irondust-fps-";
// no 0/O/1/I/L – nothing to misread when a code is read out loud
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function makeCode(): string {
  const r = crypto.getRandomValues(new Uint8Array(CODE_LEN));
  let s = "";
  for (let i = 0; i < CODE_LEN; i++) s += ALPHABET[r[i] % ALPHABET.length];
  return s;
}

/** Accepts "k7qm2", "K7Q-M2", or a full invite link; returns a clean code or null. */
export function extractCode(text: string): string | null {
  if (!text) return null;
  const hash = /[#?&]join=([A-Za-z0-9]+)/.exec(text);
  const raw = (hash ? hash[1] : text).toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (raw.length !== CODE_LEN) return null;
  for (const ch of raw) if (!ALPHABET.includes(ch)) return null;
  return raw;
}

export function inviteLink(code: string): string {
  const u = new URL(window.location.href);
  u.hash = `join=${code}`;
  return u.toString();
}

/* ----------------------------------------------------------------- config */
export const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302", "stun:global.stun.twilio.com:3478"] },
    // community relay as a last resort for strict NATs
    {
      urls: ["turn:openrelay.metered.ca:80", "turn:openrelay.metered.ca:443", "turn:openrelay.metered.ca:443?transport=tcp"],
      username: "openrelayproject",
      credential: "openrelayproject",
    },
  ],
  iceCandidatePoolSize: 2,
};

const PEER_OPTIONS: PeerOptions = { debug: 1, config: RTC_CONFIG };
const FAST_CHANNEL_ID = 42;

export type LinkState = "new" | "connecting" | "connected" | "disconnected" | "failed" | "closed";

/* ------------------------------------------------------------------- link */
/** One remote player. Wraps the reliable DataConnection + the fast channel. */
export class Link {
  conn: DataConnection | null = null;
  fast: RTCDataChannel | null = null;
  state: LinkState = "new";
  opened = false;
  lastRx = performance.now();
  onRel?: (message: Msg) => void;
  onFast?: (buffer: ArrayBuffer) => void;
  onOpen?: () => void;
  onState?: (state: LinkState) => void;

  /** guests own their Peer (host links share the host's Peer) */
  constructor(private ownedPeer: Peer | null = null) {}

  private setState(s: LinkState) {
    if (this.state === s || this.state === "closed") return;
    this.state = s;
    this.onState?.(s);
  }

  attach(conn: DataConnection) {
    this.conn = conn;
    this.setState("connecting");
    const pc = conn.peerConnection as RTCPeerConnection | null;
    if (pc) {
      try {
        const ch = pc.createDataChannel("fast", { negotiated: true, id: FAST_CHANNEL_ID, ordered: false, maxRetransmits: 0 });
        ch.binaryType = "arraybuffer";
        ch.onmessage = (e) => {
          this.lastRx = performance.now();
          if (e.data instanceof ArrayBuffer) this.onFast?.(e.data);
        };
        this.fast = ch;
      } catch {
        this.fast = null;
      }
      pc.addEventListener("iceconnectionstatechange", () => {
        const st = pc.iceConnectionState;
        if (st === "connected" || st === "completed") this.setState("connected");
        else if (st === "disconnected") this.setState("disconnected");
        else if (st === "failed") this.setState("failed");
      });
    }
    conn.on("open", () => {
      this.opened = true;
      this.lastRx = performance.now();
      this.setState("connected");
      this.onOpen?.();
    });
    conn.on("data", (d) => {
      this.lastRx = performance.now();
      if (d && typeof d === "object") this.onRel?.(d as Msg);
    });
    conn.on("close", () => this.setState("closed"));
    conn.on("error", () => this.setState("failed"));
  }

  sendRel(m: Msg) {
    if (this.conn?.open) {
      try {
        this.conn.send(m);
      } catch {
        /* link is going down – state handlers will notice */
      }
    }
  }

  sendFast(b: ArrayBuffer) {
    const ch = this.fast;
    if (ch && ch.readyState === "open" && ch.bufferedAmount < 64 * 1024) {
      try {
        ch.send(b);
      } catch {
        /* ignore */
      }
    }
  }

  close() {
    // deliberate close: mark first so our own handlers stay quiet
    this.state = "closed";
    const conn = this.conn;
    this.conn = null;
    try {
      this.fast?.close();
    } catch {
      /* ignore */
    }
    this.fast = null;
    try {
      conn?.close();
    } catch {
      /* ignore */
    }
    if (this.ownedPeer) {
      try {
        this.ownedPeer.destroy();
      } catch {
        /* ignore */
      }
      this.ownedPeer = null;
    }
  }
}

/* ------------------------------------------------------------------- host */
/** A room on the PeerJS broker. Emits a Link for every friend that connects. */
export class Room {
  code = "";
  peer: Peer | null = null;
  onLink?: (link: Link) => void;
  private dead = false;

  /** Opens a room; retries with a new code if the code is already taken. */
  static async open(onLink: (link: Link) => void): Promise<Room> {
    const room = new Room();
    room.onLink = onLink;
    let lastErr: unknown = null;
    for (let attempt = 0; attempt < 6; attempt++) {
      try {
        await room.tryOpen(makeCode());
        return room;
      } catch (e) {
        lastErr = e;
        if ((e as { type?: string })?.type !== "unavailable-id") break;
      }
    }
    room.close();
    throw new Error(describe(lastErr, "Could not open a room."));
  }

  private tryOpen(code: string) {
    return new Promise<void>((resolve, reject) => {
      this.peer?.destroy();
      const peer = new Peer(ID_PREFIX + code, PEER_OPTIONS);
      this.peer = peer;
      let settled = false;
      const timer = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        peer.destroy();
        reject(new Error("Could not reach the PeerJS matchmaking service. Check your internet connection."));
      }, 15000);
      peer.on("open", () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        this.code = code;
        resolve();
      });
      peer.on("connection", (conn) => {
        const link = new Link();
        link.attach(conn);
        this.onLink?.(link);
      });
      // keep the room joinable if the signaling socket drops
      peer.on("disconnected", () => {
        if (!this.dead && !peer.destroyed) window.setTimeout(() => !this.dead && !peer.destroyed && peer.reconnect(), 1000);
      });
      peer.on("error", (err) => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          reject(err);
        }
      });
    });
  }

  close() {
    this.dead = true;
    try {
      this.peer?.destroy();
    } catch {
      /* ignore */
    }
    this.peer = null;
  }
}

/* ------------------------------------------------------------------ guest */
/** Connects to a room by its short code. Resolves once the link is open. */
export function joinRoom(code: string, timeoutMs = 25000): Promise<Link> {
  return new Promise<Link>((resolve, reject) => {
    const peer = new Peer(PEER_OPTIONS);
    const link = new Link(peer);
    let settled = false;
    let timer = 0;
    const fail = (msg: string) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      link.close();
      reject(new Error(msg));
    };
    timer = window.setTimeout(() => fail("The host did not answer. Check the code, and that the host is still in the lobby."), timeoutMs);

    peer.on("error", (err) => {
      if (settled) return;
      const type = (err as { type?: string }).type;
      if (type === "peer-unavailable") fail(`No party found with code ${code}. Check the code and try again.`);
      else fail(describe(err, "Could not connect."));
    });
    peer.on("open", () => {
      const conn = peer.connect(ID_PREFIX + code, { reliable: true, serialization: "json" });
      link.attach(conn);
      link.onOpen = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve(link);
      };
      link.onState = (s) => {
        if (s === "failed" || s === "closed") fail("The connection to the host failed. A strict firewall or mobile network may be blocking peer-to-peer traffic.");
      };
    });
  });
}

function describe(e: unknown, fallback: string): string {
  const type = (e as { type?: string })?.type;
  const msg = (e as { message?: string })?.message;
  if (type === "network" || type === "server-error" || type === "socket-error" || type === "socket-closed") return "Could not reach the PeerJS matchmaking service. Check your internet connection.";
  if (type === "unavailable-id") return "That room code is already taken. Try again.";
  return msg || fallback;
}
