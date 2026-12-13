import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { OPTIC_BY_ID, WEAPON_BY_ID, bySlot, buildGunModel, sanitizeLoadout, saveLoadout, type Loadout, type OpticId, type Slot, type WeaponDef } from "../game/arsenal";
import type { Game } from "../game/Game";

const SLOTS: { id: Slot; label: string; key: string }[] = [
  { id: "primary", label: "Primary", key: "1" },
  { id: "secondary", label: "Secondary", key: "2" },
  { id: "melee", label: "Melee", key: "3" },
];

/** Live 3D preview of a weapon with its optic mounted (own renderer so it works over any screen). */
function GunPreview({ def, optic }: { def: WeaponDef; optic: OpticId }) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<{ set: (d: WeaponDef, o: OpticId) => void } | null>(null);

  useEffect(() => {
    const el = host.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    el.appendChild(renderer.domElement);
    renderer.domElement.style.cssText = "width:100%;height:100%;display:block;touch-action:none;cursor:grab";
    const scene = new THREE.Scene();
    const pm = new THREE.PMREMGenerator(renderer);
    const envTex = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    const key = new THREE.DirectionalLight(0xfff0d8, 2.2);
    key.position.set(-2, 3, 2);
    scene.add(key, new THREE.HemisphereLight(0xbcd0ff, 0x30281c, 0.5));
    const camera = new THREE.PerspectiveCamera(28, 1, 0.01, 20);
    const pivot = new THREE.Group();
    scene.add(pivot);
    let model: THREE.Object3D | null = null;
    let dist = 1;
    let yaw = 0.35,
      pitch = 0.12,
      drag = false,
      lastX = 0,
      lastY = 0,
      idle = 0;

    const set = (d: WeaponDef, o: OpticId) => {
      if (model) pivot.remove(model);
      const gm = buildGunModel(d, o);
      const holder = new THREE.Group();
      holder.add(gm.root);
      const box = new THREE.Box3().setFromObject(holder);
      const c = box.getCenter(new THREE.Vector3());
      gm.root.position.sub(c);
      model = holder;
      pivot.add(holder);
      const size = box.getSize(new THREE.Vector3());
      dist = Math.max(size.z * 1.25, size.y * 2.2, 0.3) / Math.tan((camera.fov * Math.PI) / 360) / 1.9;
    };
    api.current = { set };

    const resize = () => {
      const w = el.clientWidth || 1,
        h = el.clientHeight || 1;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    const cv = renderer.domElement;
    const down = (e: PointerEvent) => {
      drag = true;
      lastX = e.clientX;
      lastY = e.clientY;
      cv.setPointerCapture(e.pointerId);
      cv.style.cursor = "grabbing";
    };
    const move = (e: PointerEvent) => {
      if (!drag) return;
      yaw += (e.clientX - lastX) * 0.008;
      pitch = Math.max(-0.6, Math.min(0.8, pitch + (e.clientY - lastY) * 0.005));
      lastX = e.clientX;
      lastY = e.clientY;
      idle = 0;
    };
    const up = () => {
      drag = false;
      cv.style.cursor = "grab";
    };
    cv.addEventListener("pointerdown", down);
    cv.addEventListener("pointermove", move);
    cv.addEventListener("pointerup", up);
    cv.addEventListener("pointercancel", up);

    let raf = 0,
      last = performance.now();
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      if (!drag) {
        idle += dt;
        if (idle > 1.5) yaw += dt * 0.35;
      }
      pivot.rotation.y = yaw;
      pivot.rotation.x = pitch;
      // muzzle points +Z: look at the gun's right side so the barrel runs left to right
      camera.position.set(-dist, 0, 0);
      camera.lookAt(0, 0, 0);
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      cv.removeEventListener("pointerdown", down);
      cv.removeEventListener("pointermove", move);
      cv.removeEventListener("pointerup", up);
      cv.removeEventListener("pointercancel", up);
      envTex.dispose();
      pm.dispose();
      renderer.dispose();
      el.removeChild(cv);
      api.current = null;
    };
  }, []);

  useEffect(() => {
    api.current?.set(def, optic);
  }, [def, optic]);

  return <div ref={host} className="h-full w-full" />;
}

function Stat({ label, value, max }: { label: string; value: number; max: number }) {
  return (
    <div className="flex items-center gap-3">
      <div className="w-24 text-[11px] font-semibold uppercase tracking-[0.2em] text-white/50">{label}</div>
      <div className="h-1.5 flex-1 overflow-hidden rounded bg-white/10">
        <div className="h-full bg-gradient-to-r from-amber-500 to-amber-300" style={{ width: `${Math.max(4, Math.min(100, (value / max) * 100))}%` }} />
      </div>
    </div>
  );
}

export function LoadoutScreen({ game, onBack }: { game: Game | null; onBack: () => void }) {
  const [lo, setLo] = useState<Loadout>(() => sanitizeLoadout(game?.loadout));
  const [slot, setSlot] = useState<Slot>("primary");
  const [browse, setBrowse] = useState<string | null>(null); // weapon being inspected (not yet equipped)

  const equipped = lo[slot];
  const shownId = browse && WEAPON_BY_ID.get(browse)?.slot === slot ? browse : equipped;
  const def = WEAPON_BY_ID.get(shownId)!;
  const optic: OpticId = lo.optics[def.id] ?? def.defaultOptic;

  const commit = (next: Loadout) => {
    const clean = sanitizeLoadout(next);
    setLo(clean);
    saveLoadout(clean);
    game?.setLoadout(clean);
  };
  const equip = (id: string) => {
    setBrowse(null);
    commit({ ...lo, [slot]: id });
  };
  const setOptic = (o: OpticId) => commit({ ...lo, [slot]: def.id, optics: { ...lo.optics, [def.id]: o } });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Escape") onBack();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onBack]);

  const stats = useMemo(
    () => ({
      dmg: def.damage * def.pellets * (def.kind === "shotgun" ? 0.45 : 1),
      rate: def.kind === "melee" ? 1 / def.interval : 1 / def.interval,
      ctl: Math.max(0.1, 6 - def.recoil - def.hipSpread * 0.4),
      mob: def.speedMul,
      mag: def.mag,
    }),
    [def]
  );

  return (
    <div className="absolute inset-0 z-30 flex flex-col bg-[#080a07]/95 font-display text-white backdrop-blur-sm">
      <div className="flex items-end justify-between border-b border-white/10 px-8 pb-3 pt-5">
        <div>
          <div className="text-xs font-semibold uppercase tracking-[0.5em] text-amber-300">Armory</div>
          <h2 className="text-4xl font-bold uppercase tracking-[0.2em]">Loadout</h2>
        </div>
        <div className="flex gap-2">
          {SLOTS.map((s) => {
            const w = WEAPON_BY_ID.get(lo[s.id])!;
            return (
              <button
                key={s.id}
                onClick={() => {
                  setSlot(s.id);
                  setBrowse(null);
                }}
                className={`min-w-44 border px-4 py-2 text-left transition ${slot === s.id ? "border-amber-400 bg-amber-400/15" : "border-white/15 bg-white/5 hover:border-white/40"}`}
              >
                <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.3em] text-white/50">
                  {s.label}
                  <span className="font-mono text-white/30">[{s.key}]</span>
                </div>
                <div className="text-base font-bold uppercase tracking-wider">{w.name}</div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-[300px_1fr_360px] gap-0">
        {/* weapon list */}
        <div className="flex flex-col gap-2 overflow-y-auto border-r border-white/10 p-4">
          <div className="text-xs font-semibold uppercase tracking-[0.35em] text-white/40">Choose {slot}</div>
          {bySlot(slot).map((w) => (
            <button
              key={w.id}
              onMouseEnter={() => setBrowse(w.id)}
              onMouseLeave={() => setBrowse(null)}
              onClick={() => equip(w.id)}
              className={`border p-3 text-left transition ${lo[slot] === w.id ? "border-amber-400 bg-amber-400/15" : "border-white/10 bg-white/5 hover:border-white/40"}`}
            >
              <div className="flex items-center justify-between">
                <div className="text-lg font-bold uppercase tracking-wider">{w.name}</div>
                {lo[slot] === w.id && <span className="text-[10px] font-bold uppercase tracking-[0.3em] text-amber-300">Equipped</span>}
              </div>
              <div className="text-xs uppercase tracking-[0.2em] text-white/45">{w.caliber}</div>
              <div className="mt-1 text-sm text-white/65">{w.blurb}</div>
            </button>
          ))}
        </div>

        {/* preview */}
        <div className="relative min-h-0 bg-[radial-gradient(ellipse_at_center,rgba(255,255,255,0.07),transparent_65%)]">
          <GunPreview def={def} optic={optic} />
          <div className="pointer-events-none absolute left-6 top-4">
            <div className="text-3xl font-bold uppercase tracking-[0.18em]">{def.name}</div>
            <div className="text-sm uppercase tracking-[0.3em] text-amber-300">
              {def.caliber}
              {def.kind !== "melee" && <span className="text-white/50"> · {OPTIC_BY_ID.get(optic)!.name}</span>}
            </div>
          </div>
          <div className="pointer-events-none absolute bottom-3 left-0 right-0 text-center text-[11px] uppercase tracking-[0.35em] text-white/35">Drag to rotate</div>
        </div>

        {/* stats + optics */}
        <div className="flex flex-col gap-5 overflow-y-auto border-l border-white/10 p-5">
          <div className="flex flex-col gap-2.5">
            <div className="text-xs font-semibold uppercase tracking-[0.35em] text-white/40">Performance</div>
            <Stat label="Damage" value={stats.dmg} max={130} />
            <Stat label={def.kind === "melee" ? "Swing speed" : "Fire rate"} value={stats.rate} max={def.kind === "melee" ? 2.2 : 18} />
            {def.kind !== "melee" && <Stat label="Control" value={stats.ctl} max={6} />}
            <Stat label="Mobility" value={stats.mob} max={1.15} />
            {def.kind !== "melee" ? <Stat label="Magazine" value={stats.mag} max={40} /> : <Stat label="Reach" value={def.reach ?? 2.4} max={3} />}
          </div>

          {def.kind !== "melee" ? (
            <div className="flex flex-col gap-2">
              <div className="text-xs font-semibold uppercase tracking-[0.35em] text-white/40">Optic</div>
              {def.optics.map((id) => {
                const o = OPTIC_BY_ID.get(id)!;
                const on = optic === id && (lo[slot] === def.id || shownId === def.id);
                return (
                  <button
                    key={id}
                    onClick={() => setOptic(id)}
                    className={`border px-3 py-2 text-left transition ${on ? "border-amber-400 bg-amber-400/15" : "border-white/10 bg-white/5 hover:border-white/40"}`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold uppercase tracking-wider">{o.name}</span>
                      <span className="font-mono text-xs text-amber-300">{o.zoom}</span>
                    </div>
                    <div className="text-xs text-white/55">{o.desc}</div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="border border-white/10 bg-white/5 p-3 text-sm text-white/60">Melee weapons need no attachments. Click to attack, hold the line, and keep moving — they are silent and never run out of ammo.</div>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-white/10 px-8 py-4">
        <div className="text-xs uppercase tracking-[0.3em] text-white/40">One primary · one secondary · one melee — saved automatically</div>
        <button onClick={onBack} className="border border-amber-400 bg-amber-400/20 px-8 py-2 text-lg font-bold uppercase tracking-[0.25em] text-amber-200 transition hover:bg-amber-400/35">
          Done
        </button>
      </div>
    </div>
  );
}
