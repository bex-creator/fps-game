/**
 * IRON DUST one-code P2P transport.
 *
 * PeerJS Cloud is used ONLY to exchange WebRTC connection metadata (signaling).
 * Once connected, game messages travel directly between players over WebRTC
 * DataChannels. No Firebase, game server, database, or TURN relay is used.
 *
 * Install once with: npm install peerjs
 */
import { Peer, type DataConnection } from "peerjs";
import type { Msg } from "./protocol";

const PREFIX = "IDP2.";

// STUN helps browsers discover a direct network path. No TURN relay is listed.
export const RTC_CONFIG: RTCConfiguration = {
  iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
  iceCandidatePoolSize: 2,
};

const PEER_OPTIONS = {
  // PeerJS uses its free shared PeerServer Cloud when host/key are omitted.
  secure: true,
  debug: 1,
  config: RTC_CONFIG,
};

/** Extract an invite code from plain text or a URL containing #join=IDP2.... */
export function extractCode(text: string): string | null {
  const normalized = text.replace(/\s+/g, "");
  const match = /IDP2\.([A-Za-z0-9_-]+)/.exec(normalized);
  return match ? `${PREFIX}${match[1]}` : null;
}

function decodeInvite(code: string): string {
  const extracted = extractCode(code);
  if (!extracted) throw new Error("That doesn't look like an IRON DUST invite code.");

  const peerId = extracted.slice(PREFIX.length);

  // PeerJS peer IDs permit letters, numbers, hyphens and underscores.
  if (!peerId || peerId.length > 128 || !/^[A-Za-z0-9_-]+$/.test(peerId)) {
    throw new Error("This invite code is invalid. Check that you copied the complete code.");
  }
  return peerId;
}

export type LinkState = "new" | "connecting" | "connected" | "disconnected" | "failed" | "closed";

type PeerOpenResult = { id: string };

export class Link {
  /** The underlying RTCPeerConnection, exposed for compatibility/debugging. */
  pc: RTCPeerConnection | null = null;
  rel: DataConnection | null = null;
  fast: DataConnection | null = null;
  state: LinkState = "new";
  opened = false;
  lastRx = performance.now();
  onRel?: (message: Msg) => void;
  onFast?: (buffer: ArrayBuffer) => void;
  onOpen?: () => void;
  onState?: (state: LinkState) => void;

  private peer: Peer | null = null;
  private peerReady: Promise<PeerOpenResult> | null = null;
  private closed = false;
  private remotePeerId: string | null = null;
  private watchedConnections = new WeakSet<RTCPeerConnection>();

  private setState(state: LinkState) {
    if (this.state === state) return;
    this.state = state;
    this.onState?.(state);
  }

  /** Create a PeerJS identity and connect to the free signaling broker. */
  private async ensurePeer(): Promise<Peer> {
    if (this.closed) throw new Error("This connection has already been closed.");
    if (this.peer?.open) return this.peer;
    if (this.peerReady && this.peer) {
      await this.peerReady;
      return this.peer;
    }

    const peer = new Peer(undefined, PEER_OPTIONS);
    this.peer = peer;
    this.peerReady = new Promise<PeerOpenResult>((resolve, reject) => {
      let settled = false;
      const timeout = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        reject(new Error("Could not reach the PeerJS signaling service. Check your internet connection and try again."));
        peer.destroy();
      }, 15000);

      peer.on("open", (id) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeout);
        resolve({ id });
      });

      peer.on("connection", (connection) => this.wire(connection));

      peer.on("error", (error) => {
        const message = error?.message || "PeerJS signaling error.";
        if (!settled) {
          settled = true;
          window.clearTimeout(timeout);
          reject(new Error(message));
        } else if (this.state !== "connected" && this.state !== "closed") {
          this.setState("failed");
        }
      });

      // Losing the signaling socket does not automatically kill an established
      // direct WebRTC data connection, so do not mark active gameplay as lost here.
    });

    await this.peerReady;
    return peer;
  }

  private watchConnection(connection: DataConnection) {
    const pc = connection.peerConnection;
    if (!pc) return;
    this.pc = pc;
