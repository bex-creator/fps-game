import { MapChips } from "./Maps";
import QRCode from "qrcode";
import { useEffect, useRef, useState } from "react";
import { MAX_PLAYERS, type MatchPublic, type MpMode } from "../game/net/protocol";
import { NETWORK_HELP, type Party } from "../game/net/party";
import { CODE_LEN, extractCode, inviteLink } from "../game/net/rtc";
import type { Profile } from "../game/profile";
import { Btn, HazardStripe, Panel } from "./Menus";

export function copyText(t: string) {
  const fallback = () => {
    const ta = document.createElement("textarea");
    ta.value = t;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
    } catch {
      /* ignore */
    }
    ta.remove();
  };
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(t).catch(fallback);
  else fallback();
}

function CopyBtn({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <Btn
      small
      primary={!done}
      disabled={!text}
      onClick={() => {
        copyText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1800);
      }}
    >
      {done ? "✔ Copied" : label}
    </Btn>
  );
}

export function QR({ text, size = 190 }: { text: string; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [bad, setBad] = useState(false);
  useEffect(() => {
    if (!ref.current || !text) return;
    setBad(false);
    QRCode.toCanvas(ref.current, text, { errorCorrectionLevel: "L", margin: 2, width: size, color: { dark: "#0b0c0a", light: "#f4efe0" } }).catch(() => setBad(true));
  }, [text, size]);
  if (!text) return <div className="flex items-center justify-center bg-white/5 text-xs text-white/40" style={{ width: size, height: size }}>Generating…</div>;
  if (bad) return <div className="flex items-center justify-center bg-white/5 p-3 text-center text-xs text-white/50" style={{ width: size, height: size }}>Code too long for a QR – use Copy.</div>;
  return <canvas ref={ref} className="rounded-sm" style={{ width: size, height: size }} />;
}

export function InvitePanel({ party, onClose }: { party: Party; onClose: () => void }) {
  const [help, setHelp] = useState(false);
  const r = party.room;
  const link = r.code ? inviteLink(r.code) : "";
  const pending = party.slots.filter((s) => s.memberId === undefined).length;
  return (
    <div className="pointer-events-auto absolute right-5 top-5 z-30 flex max-h-[88vh] w-[380px] flex-col border border-white/15 bg-[#0e100c]/95 shadow-2xl backdrop-blur">
      <HazardStripe />
      <div className="flex items-center justify-between px-4 pt-3">
        <div className="text-2xl font-bold uppercase tracking-[0.2em]">Invite players</div>
        <button onClick={onClose} className="text-2xl leading-none text-white/60 hover:text-white" aria-label="Close">
          ×
        </button>
      </div>
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {r.state === "opening" && <div className="text-sm text-white/60">Opening your room…</div>}
        {r.state === "failed" && (
          <div className="space-y-2 border border-red-500/40 bg-red-950/30 p-3 text-sm text-red-200">
            {r.error}
            <div>
              <Btn small onClick={() => void party.openRoom()}>Try again</Btn>
            </div>
          </div>
        )}
        {r.state === "open" && (
          <>
            <div className="text-xs font-semibold uppercase tracking-[0.3em] text-amber-300">Tell your friends this code</div>
            <div className="select-all border border-amber-400/50 bg-amber-400/10 py-3 text-center font-mono text-5xl font-bold tracking-[0.35em] text-amber-200">{r.code}</div>
            <div className="flex gap-2">
              <CopyBtn text={r.code} label="Copy code" />
              <CopyBtn text={link} label="Copy invite link" />
            </div>
            <div className="flex items-center gap-3">
              <QR text={link} size={110} />
              <div className="text-xs leading-relaxed text-white/55">
                Friends choose <b className="text-white/80">Multiplayer → Join party</b> and type the code, or just open the invite link / scan this QR.
              </div>
            </div>
            <div className="text-xs text-white/45">
              {party.members.length}/{MAX_PLAYERS} in party{pending > 0 ? ` · ${pending} connecting…` : ""}
            </div>
          </>
        )}
        <button className="text-left text-xs font-semibold uppercase tracking-widest text-amber-300/80" onClick={() => setHelp((h) => !h)}>
          {help ? "▾" : "▸"} Connection not working?
        </button>
        {help && <div className="text-xs leading-relaxed text-white/55">{NETWORK_HELP}</div>}
      </div>
    </div>
  );
}

/* --------------------------------------------------------------- JOIN */
export function JoinPanel({ party, profile, onBack, initialCode }: { party: Party; profile: Profile; onBack: () => void; initialCode?: string }) {
  const [text, setText] = useState(initialCode ?? "");
  const j = party.join;
  const busy = j.state === "connecting" || j.state === "connected";
  const code = extractCode(text);
  const go = (c: string) => {
    if (!busy) void party.joinWithCode(c, profile);
  };
  const autoRef = useRef(false);
  useEffect(() => {
    // arrived through an invite link → connect straight away
    if (!autoRef.current && initialCode && extractCode(initialCode)) {
      autoRef.current = true;
      go(extractCode(initialCode)!);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const retry = () => {
    party.leave();
    party.reset();
    party.emit();
  };
  return (
    <Panel
      title="Join party"
      onBack={() => {
        party.leave();
        party.reset();
        party.emit();
        onBack();
      }}
    >
      <div className="w-[560px] max-w-full space-y-4">
        <div>
          <div className="mb-2 text-xs font-semibold uppercase tracking-[0.3em] text-amber-300">Enter the {CODE_LEN}-letter party code</div>
          <input
            autoFocus
            value={text}
            disabled={busy}
            maxLength={120}
            spellCheck={false}
            autoCapitalize="characters"
            onChange={(e) => {
              setText(e.target.value);
              const c = extractCode(e.target.value);
              if (c && !busy) go(c);
            }}
            onKeyDown={(e) => e.key === "Enter" && code && go(code)}
            placeholder="K7QM2"
            className="w-full border border-white/25 bg-black/60 p-3 text-center font-mono text-5xl font-bold uppercase tracking-[0.35em] text-amber-100 outline-none placeholder:text-white/15 focus:border-amber-400 disabled:opacity-60"
          />
          <div className="mt-2 flex items-center gap-3">
            <Btn small primary disabled={!code || busy} onClick={() => code && go(code)}>Join</Btn>
            <span className="text-xs text-white/40">Paste an invite link instead and it works too. You connect automatically.</span>
          </div>
        </div>
        {j.state === "connecting" && <div className="animate-pulse text-sm font-semibold uppercase tracking-widest text-white/70">Connecting to party {j.code}…</div>}
        {j.state === "connected" && <div className="text-sm font-semibold uppercase tracking-widest text-emerald-300">✔ Connected – entering the lobby…</div>}
        {j.state === "failed" && (
          <div className="border border-red-500/40 bg-red-950/30 p-3 text-sm leading-relaxed text-red-200">
            {j.error}
            <div className="mt-2">
              <Btn small onClick={retry}>Try again</Btn>
            </div>
          </div>
        )}
        <div className="text-xs leading-relaxed text-white/40">{NETWORK_HELP}</div>
      </div>
    </Panel>
  );
}

/* -------------------------------------------------------------- LOBBY */
const MODES: { id: MpMode; name: string; desc: string; players: string }[] = [
  { id: "duel", name: "1V1 Duel", desc: "First to 10 frags or best score at 5:00.", players: "2 players" },
  { id: "coop", name: "Co-op Waves", desc: "Survive escalating waves together.", players: "1–4 players" },
];

export function LobbyUI({ party, selfName, onStart, onLeave }: { party: Party; selfName: string; onStart: () => void; onLeave: () => void }) {
  const [inviteOpen, setInviteOpen] = useState(party.isHost && party.members.length === 1);
  const me = party.self;
  const host = party.isHost;
  void selfName;
  return (
    <div className="pointer-events-none absolute inset-0 z-20 font-display text-white">
      {/* party list */}
      <div className="menu-in pointer-events-auto absolute left-5 top-5 w-[330px] border border-white/15 bg-black/60 backdrop-blur-md">
        <HazardStripe />
        <div className="flex items-baseline justify-between px-4 pt-3">
          <div className="text-2xl font-bold uppercase tracking-[0.2em]">Party</div>
          <div className="text-sm font-semibold tracking-widest text-amber-300">
            {party.members.length}/{MAX_PLAYERS}
          </div>
        </div>
        <div className="space-y-1.5 p-3">
          {party.members.map((m) => (
            <div key={m.id} className={`flex items-center gap-2 border px-2.5 py-2 ${m.id === party.selfId ? "border-amber-400/50 bg-amber-400/10" : "border-white/10 bg-white/[0.03]"}`}>
              <span className={`h-2.5 w-2.5 rounded-full ${m.conn === "connected" ? "bg-emerald-400" : m.conn === "reconnecting" ? "animate-pulse bg-amber-400" : "bg-red-500"}`} title={m.conn} />
              <span className="flex-1 truncate text-lg font-bold tracking-wider">
                {m.id === 0 && <span className="mr-1 text-amber-300" title="Party leader">★</span>}
                {m.name}
                {m.id === party.selfId && <span className="ml-1 text-xs font-semibold text-white/40">(you)</span>}
              </span>
              {m.id === 0 ? <span className="text-[11px] font-bold uppercase tracking-widest text-amber-300">Leader</span> : <span className={`text-[11px] font-bold uppercase tracking-widest ${m.ready ? "text-emerald-300" : "text-white/40"}`}>{m.ready ? "Ready" : "Not ready"}</span>}
              {m.id !== party.selfId && m.conn === "connected" && <span className="w-12 text-right font-mono text-[11px] text-white/40">{m.ping ? m.ping + "ms" : ""}</span>}
              {m.conn !== "connected" && <span className="text-[11px] font-bold uppercase text-red-300">{m.conn === "reconnecting" ? "Reconnecting" : "Lost"}</span>}
            </div>
          ))}
          {Array.from({ length: Math.max(0, MAX_PLAYERS - party.members.length) }).map((_, i) => (
            <div key={i} className="border border-dashed border-white/10 px-2.5 py-2 text-sm uppercase tracking-widest text-white/25">
              Open slot
            </div>
          ))}
        </div>
      </div>

      {/* mode selection */}
      <div className="menu-in absolute left-1/2 top-5 flex -translate-x-1/2 gap-3">
        {MODES.map((m) => (
          <button
            key={m.id}
            disabled={!host}
            onClick={() => party.setMode(m.id)}
            className={`pointer-events-auto w-[250px] border px-4 py-3 text-left backdrop-blur-md transition-all disabled:cursor-default ${party.mode === m.id ? "border-amber-400 bg-amber-400/20" : "border-white/15 bg-black/55 enabled:hover:border-amber-400/60"}`}
          >
            <div className="flex items-baseline justify-between">
              <span className="text-xl font-bold uppercase tracking-[0.18em]">{m.name}</span>
              <span className="text-[11px] font-semibold uppercase tracking-widest text-amber-300/80">{m.players}</span>
            </div>
            <div className="text-xs text-white/55">{m.desc}</div>
          </button>
        ))}
      </div>

      <MapChips selected={party.mapId} host={host} onSelect={(id) => party.setMap(id)} />

      {/* bottom actions */}
      <div className="absolute bottom-6 left-1/2 flex -translate-x-1/2 flex-col items-center gap-2">
        {host && party.startBlocker && <div className="rounded-sm bg-black/60 px-3 py-1 text-sm font-semibold uppercase tracking-widest text-amber-200">{party.startBlocker}</div>}
        {!host && <div className="rounded-sm bg-black/60 px-3 py-1 text-sm font-semibold uppercase tracking-widest text-white/60">{me?.ready ? "Waiting for the leader to start…" : "Press ready when you're set"}</div>}
        <div className="pointer-events-auto flex gap-3">
          {host ? (
            <>
              <Btn primary disabled={!party.canStart} onClick={onStart}>▶ Start match</Btn>
              <Btn onClick={() => setInviteOpen((o) => !o)}>Invite</Btn>
            </>
          ) : (
            <Btn primary onClick={() => party.setReady(!me?.ready)}>{me?.ready ? "✔ Ready" : "Ready up"}</Btn>
          )}
          <Btn onClick={onLeave}>Leave party</Btn>
        </div>
        <div className="text-[11px] uppercase tracking-[0.3em] text-white/40">WASD move · Shift run · hold mouse &amp; drag to look · wheel zoom</div>
      </div>
      {host && inviteOpen && <InvitePanel party={party} onClose={() => setInviteOpen(false)} />}
    </div>
  );
}

/* ------------------------------------------------------------ RESULTS */
export function ResultsPanel({ match, selfId, isHost, onRematch, onLobby, onLeave }: { match: MatchPublic | null; selfId: number; isHost: boolean; onRematch: () => void; onLobby: () => void; onLeave: () => void }) {
  if (!match) return null;
  const rows = [...match.rows].sort((a, b) => b.score - a.score || b.kills - a.kills);
  let title = "Match over",
    sub = "";
  let tone = "text-white";
  if (match.mode === "duel") {
    if (match.outcome === "draw") (title = "Draw"), (sub = "Perfectly matched.");
    else if (match.winner === selfId) (title = "Victory"), (sub = "You won the duel."), (tone = "text-emerald-300");
    else (title = "Defeat"), (sub = "Your opponent took the duel."), (tone = "text-red-400");
  } else {
    if (match.outcome === "defeat") (title = "Squad down"), (sub = `The compound fell on wave ${match.wave}.`), (tone = "text-red-400");
    else (title = "Mission ended"), (sub = `Your squad held out to wave ${match.wave}.`), (tone = "text-emerald-300");
  }
  return (
    <div className="fade-in pointer-events-auto absolute inset-0 z-20 flex items-center justify-center bg-gradient-to-b from-black/70 to-black/90 font-display text-white">
      <div className="relative w-[760px] max-w-[94vw] border border-white/15 bg-black/70 p-10 backdrop-blur">
        <HazardStripe className="absolute left-0 top-0" />
        <div className="mt-2 text-xs font-semibold uppercase tracking-[0.5em] text-white/50">{match.mode === "duel" ? "1V1 duel" : "Co-op wave survival"}</div>
        <h2 className={`text-7xl font-bold uppercase tracking-[0.15em] ${tone}`}>{title}</h2>
        <div className="mb-6 text-lg text-white/60">{sub}</div>
        <div className="mb-8 border border-white/10">
          <div className="grid grid-cols-[1fr_90px_90px_90px_110px] bg-white/5 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.3em] text-white/50">
            <span>Operator</span>
            <span className="text-right">Kills</span>
            <span className="text-right">{match.mode === "duel" ? "Deaths" : "Headshots"}</span>
            <span className="text-right">{match.mode === "duel" ? "—" : "Status"}</span>
            <span className="text-right">Score</span>
          </div>
          {rows.map((r) => (
            <div key={r.id} className={`grid grid-cols-[1fr_90px_90px_90px_110px] px-4 py-2.5 text-xl font-bold tabular-nums ${r.id === selfId ? "bg-amber-400/10 text-amber-200" : ""}`}>
              <span className="truncate tracking-wider">
                {r.name} {r.id === match.winner && <span className="text-amber-300">★</span>}
              </span>
              <span className="text-right">{r.kills}</span>
              <span className="text-right">{match.mode === "duel" ? r.deaths : r.headshots}</span>
              <span className="text-right text-sm text-white/50">{match.mode === "duel" ? "" : r.dead ? "Down" : "Alive"}</span>
              <span className="text-right">{r.score.toLocaleString()}</span>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-4">
          {isHost ? (
            <>
              <Btn primary onClick={onRematch}>↻ Rematch</Btn>
              <Btn onClick={onLobby}>Return to lobby</Btn>
            </>
          ) : (
            <div className="text-sm font-semibold uppercase tracking-[0.25em] text-white/55">Waiting for the party leader…</div>
          )}
          <Btn onClick={onLeave}>Leave party</Btn>
        </div>
      </div>
    </div>
  );
}

export function DownedOverlay({ mode, respawn }: { mode: MpMode; respawn: boolean }) {
  void respawn;
  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center bg-gradient-to-b from-red-950/40 to-black/60 font-display text-white">
      <div className="text-6xl font-bold uppercase tracking-[0.25em] text-red-400 drop-shadow-[0_4px_16px_rgba(0,0,0,0.9)]">You are down</div>
      <div className="mt-2 text-lg font-semibold uppercase tracking-[0.3em] text-white/70">{mode === "duel" ? "Respawning shortly…" : "Your squad can still hold – you return at the next wave"}</div>
    </div>
  );
}
