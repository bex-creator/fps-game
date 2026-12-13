/**
 * Party / session manager on top of direct WebRTC links.
 * Topology: star – every guest connects directly to the host (RTCDataChannel), the host coordinates
 * and relays. There is no server of any kind; connection codes are exchanged by the players.
 */
import { sanitizeProfile, type Profile } from "../profile";
import { Link, Room, joinRoom, type LinkState } from "./rtc";
import { MAX_PLAYERS, type ConnState, type MpMode, type Msg, type PlayerPublic } from "./protocol";

/** a connected-but-maybe-not-yet-introduced remote player (host side) */
export interface Slot {
  link: Link;
  memberId?: number;
  born: number;
}

export interface RoomState {
  state: "idle" | "opening" | "open" | "failed";
  code: string;
  error?: string;
}

export interface JoinState {
  state: "idle" | "connecting" | "connected" | "failed";
  code: string;
  error?: string;
}

export const NETWORK_HELP =
  "Connections are direct peer-to-peer (WebRTC). The short code is only used to find the host. If it won't connect, try the same Wi-Fi, turn off VPNs/ad-blockers that block WebRTC, or switch off mobile data / strict guest Wi-Fi.";

type Listener = () => void;
const GRACE_MS = 30000;
const RESERVE_MS = 180000;

export class Party {
  role: "none" | "host" | "guest" = "none";
  selfId = 0;
  profile: Profile;
  members: PlayerPublic[] = [];
  mode: MpMode = "coop";
  /** map chosen by the host (synchronised to every peer through the roster) */
  mapId = "compound";
  phase: "lobby" | "match" = "lobby";
  slots: Slot[] = [];
  room: RoomState = { state: "idle", code: "" };
  join: JoinState = { state: "idle", code: "" };
  closedReason = "";
  onMsg?: (from: number, m: Msg) => void;
  onFast?: (from: number, b: ArrayBuffer) => void;
  onStart?: (m: Msg) => void;
  onToLobby?: () => void;
  onMemberLeft?: (id: number) => void;
  onMemberJoined?: (id: number) => void;

  private links = new Map<number, Link>();
  private roomHandle: Room | null = null;
  private reserved = new Map<string, { id: number; until: number }>();
  private lastSeen = new Map<number, number>();
  private listeners = new Set<Listener>();
  private guestLink: Link | null = null;
  private timer = 0;
  private lastPingT = 0;
  private lastRoster = 0;
  private joinTimer = 0;

  constructor(profile: Profile) {
    this.profile = profile;
  }

  get active() {
    return this.role !== "none";
  }
  get isHost() {
    return this.role === "host";
  }
  get self(): PlayerPublic | undefined {
    return this.members.find((m) => m.id === this.selfId);
  }
  member(id: number) {
    return this.members.find((m) => m.id === id);
  }
  subscribe(fn: Listener) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  emit() {
    this.listeners.forEach((f) => f());
  }

  /* --------------------------------------------------------------- host */
  startHost(profile: Profile) {
    this.reset();
    this.profile = profile;
    this.role = "host";
    this.selfId = 0;
    this.members = [{ id: 0, name: profile.name, profile, ready: true, conn: "connected", ping: 0 }];
    this.startTimer();
    void this.openRoom();
    this.emit();
  }

  /** open (or re-open) the room and get the short join code */
  async openRoom() {
    this.roomHandle?.close();
    this.roomHandle = null;
    this.room = { state: "opening", code: "" };
    this.emit();
    try {
      const handle = await Room.open((link) => this.acceptLink(link));
      if (this.role !== "host") return handle.close();
      this.roomHandle = handle;
      this.room = { state: "open", code: handle.code };
    } catch (e) {
      this.room = { state: "failed", code: "", error: (e as Error)?.message ?? "Could not open a room." };
    }
    this.emit();
  }

  get canInviteMore() {
    return this.isHost && this.members.length < MAX_PLAYERS;
  }

  /** a friend connected to our room – wait for their "hello" */
  private acceptLink(link: Link) {
    const slot: Slot = { link, born: performance.now() };
    this.slots.push(slot);
    link.onState = (s) => this.onHostLinkState(slot, s);
    link.onRel = (m) => this.hostRx(slot, m);
    link.onFast = (b) => {
      if (slot.memberId !== undefined) {
        this.lastSeen.set(slot.memberId, performance.now());
        this.onFast?.(slot.memberId, b);
      }
    };
    // never keep a stranger around that doesn't introduce itself
    window.setTimeout(() => {
      if (slot.memberId === undefined) {
        link.close();
        this.slots = this.slots.filter((x) => x !== slot);
      }
    }, 15000);
  }

  private onHostLinkState(slot: Slot, s: LinkState) {
    const id = slot.memberId;
    if (id === undefined) {
      if (s === "failed" || s === "closed") this.slots = this.slots.filter((x) => x !== slot);
      return;
    }
    // a stale link that was replaced by a reconnect must not touch the member
    if (this.links.get(id) !== slot.link) return;
    const m = this.member(id);
    if (!m) return;
    if (s === "disconnected") this.setConn(m, "reconnecting");
    else if (s === "connected") this.setConn(m, "connected");
    else if (s === "failed" || s === "closed") this.dropMember(id, "connection lost");
  }

  private setConn(m: PlayerPublic, c: ConnState) {
    if (m.conn === c) return;
    m.conn = c;
    this.pushRoster();
  }

  private hostRx(slot: Slot, m: Msg) {
    const now = performance.now();
    if (m.t === "hello") {
      const profile = m.profile as Profile;
      const cid = String(profile?.cid ?? "");
      const reserved = this.reserved.get(cid);
      let id = reserved?.id;
      const existing = id !== undefined ? this.member(id) : this.members.find((x) => x.id !== 0 && x.profile.cid === cid);
      if (existing) id = existing.id;
      if (id === undefined) {
        if (this.members.length >= MAX_PLAYERS) return void slot.link.sendRel({ t: "reject", reason: "The party is full." });
        if (this.phase === "match") return void slot.link.sendRel({ t: "reject", reason: "A match is in progress. Ask the host to return to the lobby first." });
        for (let i = 1; i < MAX_PLAYERS; i++) if (!this.member(i) && ![...this.reserved.values()].some((r) => r.id === i)) {
          id = i;
          break;
        }
      }
      if (id === undefined) return void slot.link.sendRel({ t: "reject", reason: "The party is full." });
      // replace an old link of a reconnecting member
      const old = this.links.get(id);
      if (old && old !== slot.link) old.close();
      slot.memberId = id;
      this.links.set(id, slot.link);
      this.lastSeen.set(id, now);
      this.reserved.delete(cid);
      const entry: PlayerPublic = { id, name: profile.name, profile, ready: false, conn: "connected", ping: 0 };
      const idx = this.members.findIndex((x) => x.id === id);
      if (idx >= 0) this.members[idx] = { ...entry, ready: this.members[idx].ready };
      else this.members.push(entry);
      this.members.sort((a, b) => a.id - b.id);
      slot.link.sendRel({ t: "welcome", id, members: this.members, mode: this.mode, phase: this.phase, map: this.mapId });
      this.pushRoster();
      this.onMemberJoined?.(id);
      return;
    }
    const from = slot.memberId;
    if (from === undefined) return;
    this.lastSeen.set(from, now);
    const mem = this.member(from);
    switch (m.t) {
      case "ready":
        if (mem) mem.ready = !!m.v;
        return this.pushRoster();
      case "profile":
        if (mem) {
          mem.profile = m.p;
          mem.name = m.p.name;
        }
        return this.pushRoster();
      case "pong":
        if (mem) mem.ping = Math.round(performance.now() - m.ts);
        return;
      case "leave":
        return this.dropMember(from, "left the party", true);
      default:
        this.onMsg?.(from, m);
    }
  }

  private dropMember(id: number, why: string, permanent = false) {
    const m = this.member(id);
    const link = this.links.get(id);
    if (!m) return;
    if (!permanent && this.phase === "match") this.reserved.set(m.profile.cid, { id, until: performance.now() + RESERVE_MS });
    this.members = this.members.filter((x) => x.id !== id);
    this.links.delete(id);
    this.lastSeen.delete(id);
    link?.close();
    this.slots = this.slots.filter((s) => s.memberId !== id);
    this.onMemberLeft?.(id);
    this.pushRoster();
    void why;
  }

  setMap(id: string) {
    if (!this.isHost || this.phase !== "lobby") return;
    this.mapId = id;
    this.pushRoster();
  }

  setMode(mode: MpMode) {
    if (!this.isHost || this.phase !== "lobby") return;
    this.mode = mode;
    this.members.forEach((m) => (m.ready = m.id === 0));
    this.pushRoster();
  }

  get everyoneReady() {
    return this.members.every((m) => m.id === 0 || (m.ready && m.conn === "connected"));
  }
  get canStart() {
    if (!this.isHost || this.phase !== "lobby" || !this.everyoneReady) return false;
    return this.mode === "duel" ? this.members.length === 2 : this.members.length >= 1;
  }
  get startBlocker(): string {
    if (this.mode === "duel" && this.members.length !== 2) return "1v1 needs exactly two players in the party.";
    if (!this.everyoneReady) return "Waiting for everyone to be ready.";
    return "";
  }

  startMatch(extra: Record<string, unknown> = {}) {
    if (!this.isHost || !this.canStart) return false;
    this.phase = "match";
    const m: Msg = { ...extra, t: "start", mode: this.mode, map: this.mapId, seed: (Math.random() * 1e9) | 0 };
    this.broadcast(m);
    this.pushRoster();
    this.onStart?.(m);
    return true;
  }

  rematch() {
    if (!this.isHost) return;
    this.phase = "match";
    const m: Msg = { t: "start", mode: this.mode, map: this.mapId, seed: (Math.random() * 1e9) | 0, rematch: true };
    this.broadcast(m);
    this.pushRoster();
    this.onStart?.(m);
  }

  backToLobby() {
    if (!this.isHost) return;
    this.phase = "lobby";
    this.members.forEach((m) => (m.ready = m.id === 0));
    this.broadcast({ t: "tolobby" });
    this.pushRoster();
    this.onToLobby?.();
  }

  /* -------------------------------------------------------------- guest */
  async joinWithCode(code: string, profile: Profile) {
    this.reset();
    this.profile = profile;
    this.role = "guest";
    this.join = { state: "connecting", code };
    this.emit();
    try {
      const link = await joinRoom(code);
      if (this.role !== "guest" || this.join.code !== code) return link.close();
      this.guestLink = link;
      link.onRel = (m) => this.guestRx(m);
      link.onFast = (b) => {
        this.lastSeen.set(0, performance.now());
        this.onFast?.(0, b);
      };
      link.onState = (s) => {
        if (s === "failed" || s === "closed") {
          if (this.join.state !== "failed") this.guestClosed(this.join.state === "connected" ? "Connection to the host was lost." : "The connection failed. " + NETWORK_HELP);
        } else if (s === "disconnected" && this.join.state === "connected") {
          const h = this.member(0);
          if (h) this.setConn(h, "reconnecting");
          this.emit();
        } else if (s === "connected" && this.join.state === "connected") {
          const h = this.member(0);
          if (h) this.setConn(h, "connected");
          this.emit();
        }
      };
      this.lastSeen.set(0, performance.now());
      this.startTimer();
      link.sendRel({ t: "hello", profile: this.profile });
      // the host answers with "welcome" – bail out if it never does
      this.joinTimer = window.setTimeout(() => {
        if (this.join.state === "connecting") this.guestClosed("The host did not accept the connection. " + NETWORK_HELP);
      }, 15000);
    } catch (e) {
      if (this.role !== "guest") return;
      this.role = "none";
      this.join = { state: "failed", code, error: (e as Error)?.message ?? "Could not connect." };
    }
    this.emit();
  }

  private guestRx(m: Msg) {
    this.lastSeen.set(0, performance.now());
    switch (m.t) {
      case "welcome":
        this.selfId = m.id;
        this.members = (m.members as PlayerPublic[]).map((x) => ({ ...x, profile: sanitizeProfile(x.profile) }));
        this.mode = m.mode;
        this.phase = m.phase;
        if (m.map) this.mapId = m.map;
        this.join = { state: "connected", code: this.join.code };
        clearTimeout(this.joinTimer);
        return this.emit();
      case "reject":
        return this.guestClosed(m.reason ?? "The host rejected the connection.");
      case "roster":
        this.members = (m.members as PlayerPublic[]).map((x) => ({ ...x, profile: sanitizeProfile(x.profile) }));
        this.mode = m.mode;
        this.phase = m.phase;
        if (m.map) this.mapId = m.map;
        return this.emit();
      case "ping":
        this.guestLink?.sendRel({ t: "pong", ts: m.ts });
        return;
      case "start":
        this.phase = "match";
        this.guestLink?.sendRel({ t: "profile", p: this.profile });
        this.onStart?.(m);
        return this.emit();
      case "tolobby":
        this.phase = "lobby";
        this.onToLobby?.();
        return this.emit();
      case "bye":
        return this.guestClosed("The host closed the party.");
      default:
        this.onMsg?.(0, m);
    }
  }

  private guestClosed(reason: string) {
    this.closedReason = reason;
    if (this.join.state !== "connected") this.join = { ...this.join, state: "failed", error: reason };
    this.guestLink?.close();
    this.guestLink = null;
    this.members = [];
    this.stopTimer();
    this.emit();
    this.onMemberLeft?.(0);
  }

  /* ------------------------------------------------------------- common */
  setReady(v: boolean) {
    const s = this.self;
    if (this.role === "guest") {
      if (s) s.ready = v;
      this.guestLink?.sendRel({ t: "ready", v });
      this.emit();
    }
  }

  updateProfile(p: Profile) {
    this.profile = p;
    if (this.role === "host") {
      const s = this.self;
      if (s) {
        s.profile = p;
        s.name = p.name;
      }
      this.pushRoster();
    } else if (this.role === "guest") {
      const s = this.self;
      if (s) {
        s.profile = p;
        s.name = p.name;
      }
      this.guestLink?.sendRel({ t: "profile", p });
      this.emit();
    }
  }

  /** reliable send. host: to a specific guest id; guest: always to the host */
  send(to: number, m: Msg) {
    if (this.role === "host") this.links.get(to)?.sendRel(m);
    else if (this.role === "guest") this.guestLink?.sendRel(m);
  }
  broadcast(m: Msg, except = -1) {
    if (this.role !== "host") return;
    for (const [id, l] of this.links) if (id !== except) l.sendRel(m);
  }
  sendFast(to: number, b: ArrayBuffer) {
    if (this.role === "host") this.links.get(to)?.sendFast(b);
    else if (this.role === "guest") this.guestLink?.sendFast(b);
  }
  broadcastFast(b: ArrayBuffer, except = -1) {
    if (this.role !== "host") return;
    for (const [id, l] of this.links) if (id !== except) l.sendFast(b);
  }
  linkedIds(): number[] {
    return [...this.links.keys()];
  }

  pushRoster() {
    if (this.role === "host") {
      this.broadcast({ t: "roster", members: this.members, mode: this.mode, phase: this.phase, map: this.mapId });
      this.lastRoster = performance.now();
    }
    this.emit();
  }

  private startTimer() {
    this.stopTimer();
    this.timer = window.setInterval(() => this.tick(), 500);
  }
  private stopTimer() {
    clearInterval(this.timer);
    this.timer = 0;
  }

  private tick() {
    const now = performance.now();
    if (this.role === "host") {
      if (now - this.lastPingT > 2000) {
        this.lastPingT = now;
        this.broadcast({ t: "ping", ts: now });
      }
      for (const m of [...this.members]) {
        if (m.id === 0) continue;
        const seen = this.lastSeen.get(m.id) ?? now;
        const silent = now - seen;
        if (silent > GRACE_MS) this.dropMember(m.id, "timed out");
        else if (silent > 6000 && m.conn === "connected") this.setConn(m, "reconnecting");
        else if (silent < 3000 && m.conn === "reconnecting" && this.links.get(m.id)?.state === "connected") this.setConn(m, "connected");
      }
      for (const [cid, r] of this.reserved) if (r.until < now) this.reserved.delete(cid);
      if (now - this.lastRoster > 4000) this.pushRoster();
    } else if (this.role === "guest" && this.join.state === "connected") {
      const seen = this.lastSeen.get(0) ?? now;
      if (now - seen > GRACE_MS) this.guestClosed("Lost connection to the host (timed out).");
      else if (now - seen > 6000) {
        const h = this.member(0);
        if (h && h.conn === "connected") {
          h.conn = "reconnecting";
          this.emit();
        }
      } else {
        const h = this.member(0);
        if (h && h.conn === "reconnecting") {
          h.conn = "connected";
          this.emit();
        }
      }
    }
  }

  leave() {
    if (this.role === "host") this.broadcast({ t: "bye" });
    else if (this.role === "guest") this.guestLink?.sendRel({ t: "leave" });
    window.setTimeout(() => this.reset(), 60);
    this.role = "none";
    this.members = [];
    this.phase = "lobby";
    this.emit();
  }

  /** wipe everything */
  reset() {
    this.stopTimer();
    clearTimeout(this.joinTimer);
    for (const l of this.links.values()) l.close();
    this.links.clear();
    for (const s of this.slots) s.link.close();
    this.slots = [];
    this.roomHandle?.close();
    this.roomHandle = null;
    this.room = { state: "idle", code: "" };
    this.guestLink?.close();
    this.guestLink = null;
    this.reserved.clear();
    this.lastSeen.clear();
    this.members = [];
    this.role = "none";
    this.phase = "lobby";
    this.join = { state: "idle", code: "" };
    this.closedReason = "";
  }
}
