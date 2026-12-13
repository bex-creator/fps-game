import * as THREE from "three";
import { cloneModel, prepGun, type ModelName } from "./assets";
import type { GunSound } from "./audio";
import { enhanceWeaponMaterial } from "./materials";

/* ------------------------------------------------------------------ types */
export type Slot = "primary" | "secondary" | "melee";
export type Kind = "rifle" | "smg" | "pistol" | "shotgun" | "sniper" | "melee";
export type OpticId = "iron" | "reddot" | "holo" | "reflex" | "acog" | "scope6" | "scope10";
export type V3 = [number, number, number];

export interface WeaponDef {
  id: string;
  name: string;
  slot: Slot;
  kind: Kind;
  caliber: string;
  blurb: string;
  model: ModelName | "knife" | "tomahawk" | "machete";
  auto: boolean;
  interval: number;
  damage: number;
  pellets: number;
  hipSpread: number;
  adsSpread: number;
  recoil: number;
  recoilH: number;
  mag: number;
  reserve: number;
  maxReserve: number;
  reload: number;
  /** ADS field of view with a 1x sight; magnified optics multiply it */
  adsFov: number;
  adsTime: number;
  headMult: number;
  falloff: number;
  speedMul: number;
  sound: GunSound;
  shellPerReload?: boolean;
  reach?: number;
  /** iron-sight eye point (model space). The view-model origin sits here. */
  anchor: V3;
  muzzle: V3;
  eject: V3;
  gripR: V3;
  gripL: V3;
  handRotX: number;
  /** where the right hand rests in camera space when hip-firing */
  hipTarget: V3;
  /** distance between the camera and the rear sight when aiming over irons */
  ironRelief: number;
  /** optic rail: x offset, rail-top height, z of the optic's rear lens, whether a rail strip has to be drawn */
  mount: { x: number; y: number; z: number; rail: boolean };
  /** node names / prefixes hidden whenever an optic replaces the iron sights */
  hide: string[];
  optics: OpticId[];
  defaultOptic: OpticId;
  magNode?: string;
  moverNode?: string;
  moverKind?: "slide" | "pump" | "bolt" | "carrier";
  /** orientation of third-party low-poly models */
  fit?: { rotY: number; scale: number; offset: V3 };
  flash: number;
}

const RIFLE_OPTICS: OpticId[] = ["iron", "reddot", "holo", "reflex", "acog", "scope6"];

const common = {
  auto: false,
  pellets: 1,
  headMult: 2.3,
  falloff: 60,
  speedMul: 1,
  handRotX: -0.25,
  ironRelief: 0.3,
  flash: 1.2,
};

function meleeDef(id: "knife" | "tomahawk" | "machete", name: string, blurb: string, damage: number, interval: number, reach: number, speedMul: number, weight: number): WeaponDef {
  return {
    ...common,
    id,
    name,
    slot: "melee",
    kind: "melee",
    caliber: "Melee",
    blurb,
    model: id,
    interval,
    damage,
    hipSpread: 0,
    adsSpread: 0,
    recoil: weight * 0.4,
    recoilH: 0,
    mag: 0,
    reserve: 0,
    maxReserve: 0,
    reload: 0,
    adsFov: 70,
    adsTime: 0.2,
    headMult: 1.6,
    falloff: 99,
    speedMul,
    reach,
    sound: "pistol",
    anchor: [0, 0, 0],
    muzzle: [0, 0.2, 0.1],
    eject: [0, 0, 0],
    gripR: [0, 0, 0],
    gripL: [0, 0, 0],
    handRotX: -0.5,
    hipTarget: [0.2, -0.27, -0.42],
    mount: { x: 0, y: 0, z: 0, rail: false },
    hide: [],
    optics: ["iron"],
    defaultOptic: "iron",
    flash: 0,
  };
}

/* ----------------------------------------------------------------- weapons */
export const WEAPONS: WeaponDef[] = [
  /* ------------------------------ primaries */
  {
    ...common,
    id: "rifle",
    name: "M4A1 CARBINE",
    slot: "primary",
    kind: "rifle",
    caliber: "5.56x45mm",
    blurb: "Accurate and easy to control. The all-rounder.",
    model: "rifle",
    auto: true,
    interval: 0.075,
    damage: 26,
    hipSpread: 2.4,
    adsSpread: 0.25,
    recoil: 0.5,
    recoilH: 0.22,
    mag: 30,
    reserve: 120,
    maxReserve: 240,
    reload: 2.1,
    adsFov: 52,
    adsTime: 0.14,
    sound: "rifle",
    anchor: [0.001, 0.2615, -0.05],
    muzzle: [0, 0.205, 0.57],
    eject: [-0.02, 0.2, 0.04],
    gripR: [0, 0.085, -0.06],
    gripL: [0, 0.2, 0.25],
    hipTarget: [0.17, -0.29, -0.47],
    mount: { x: 0.001, y: 0.246, z: -0.075, rail: true },
    hide: ["Sight", "Sight_2", "Switch1", "Switch2"],
    optics: RIFLE_OPTICS,
    defaultOptic: "iron",
    magNode: "Magazine",
    moverNode: "Charging_Handle",
    moverKind: "carrier",
  },
  {
    ...common,
    id: "ak47",
    name: "AK-47",
    slot: "primary",
    kind: "rifle",
    caliber: "7.62x39mm",
    blurb: "Hard-hitting and rugged, with a heavier kick.",
    model: "ak47",
    auto: true,
    interval: 0.1,
    damage: 33,
    hipSpread: 2.9,
    adsSpread: 0.32,
    recoil: 0.78,
    recoilH: 0.36,
    mag: 30,
    reserve: 120,
    maxReserve: 210,
    reload: 2.4,
    adsFov: 53,
    adsTime: 0.15,
    falloff: 55,
    headMult: 2.2,
    speedMul: 0.98,
    sound: "rifle",
    anchor: [0, 0.0505, 0.155],
    muzzle: [0, 0, 0.585],
    eject: [-0.02, 0.018, 0.06],
    gripR: [0, -0.065, -0.062],
    gripL: [0, -0.034, 0.26],
    hipTarget: [0.17, -0.29, -0.47],
    mount: { x: 0, y: 0.04, z: 0.0, rail: true },
    hide: ["rear_sight"],
    optics: RIFLE_OPTICS,
    defaultOptic: "iron",
    magNode: "magazine_assembly",
    moverNode: "bolt_carrier_assembly",
    moverKind: "carrier",
  },
  {
    ...common,
    id: "smg",
    name: "M3 GREASE GUN",
    slot: "primary",
    kind: "smg",
    caliber: ".45 ACP",
    blurb: "Very high rate of fire, great on the move.",
    model: "smg",
    auto: true,
    interval: 0.055,
    damage: 17,
    hipSpread: 2.9,
    adsSpread: 0.45,
    recoil: 0.34,
    recoilH: 0.28,
    mag: 40,
    reserve: 160,
    maxReserve: 320,
    reload: 1.8,
    adsFov: 56,
    adsTime: 0.11,
    headMult: 2,
    falloff: 40,
    speedMul: 1.08,
    sound: "smg",
    anchor: [0, 0.34, 0.05],
    muzzle: [0, 0.285, 0.47],
    eject: [-0.02, 0.31, 0.17],
    gripR: [0, 0.14, -0.05],
    gripL: [0, 0.28, 0.34],
    hipTarget: [0.17, -0.3, -0.5],
    mount: { x: 0, y: 0.335, z: -0.04, rail: true },
    hide: [],
    optics: ["iron", "reddot", "holo", "reflex"],
    defaultOptic: "iron",
    magNode: "Magazine",
    moverNode: "Charging_Handle",
    moverKind: "carrier",
    flash: 0.8,
  },
  {
    ...common,
    id: "shotgun",
    name: "M870 SHOTGUN",
    slot: "primary",
    kind: "shotgun",
    caliber: "12 gauge",
    blurb: "Pump action. Devastating up close.",
    model: "shotgun",
    interval: 0.85,
    damage: 13,
    pellets: 9,
    hipSpread: 4.2,
    adsSpread: 3,
    recoil: 5,
    recoilH: 0.9,
    mag: 6,
    reserve: 36,
    maxReserve: 60,
    reload: 0.5,
    adsFov: 60,
    adsTime: 0.17,
    headMult: 1.6,
    falloff: 12,
    speedMul: 0.95,
    sound: "shotgun",
    shellPerReload: true,
    anchor: [0, 0.235, 0.1],
    muzzle: [0, 0.195, 0.8],
    eject: [-0.02, 0.215, 0.13],
    gripR: [0, 0.15, -0.085],
    gripL: [0, 0.18, 0.44],
    hipTarget: [0.16, -0.29, -0.5],
    mount: { x: 0, y: 0.241, z: 0.0, rail: true },
    hide: [],
    optics: ["iron", "reddot", "holo", "reflex"],
    defaultOptic: "iron",
    moverNode: "Pump",
    moverKind: "pump",
  },
  {
    ...common,
    id: "m590",
    name: "M590A1 SHOTGUN",
    slot: "primary",
    kind: "shotgun",
    caliber: "12 gauge",
    blurb: "Eight-shell pump gun with a ghost-ring sight.",
    model: "m590",
    interval: 0.78,
    damage: 12,
    pellets: 10,
    hipSpread: 3.8,
    adsSpread: 2.6,
    recoil: 4.4,
    recoilH: 0.8,
    mag: 8,
    reserve: 40,
    maxReserve: 64,
    reload: 0.46,
    adsFov: 58,
    adsTime: 0.16,
    headMult: 1.6,
    falloff: 13,
    speedMul: 0.95,
    sound: "shotgun",
    shellPerReload: true,
    anchor: [0, 0.0425, -0.004],
    muzzle: [0, 0, 0.685],
    eject: [-0.02, 0.008, 0.05],
    gripR: [0, -0.05, -0.078],
    gripL: [0, -0.054, 0.36],
    hipTarget: [0.16, -0.29, -0.5],
    mount: { x: 0, y: 0.027, z: -0.03, rail: false },
    hide: ["rear_sight"],
    optics: ["iron", "reddot", "holo", "reflex"],
    defaultOptic: "iron",
    moverNode: "forend_assembly",
    moverKind: "pump",
  },
  {
    ...common,
    id: "sniper",
    name: "SR-54 BOLT RIFLE",
    slot: "primary",
    kind: "sniper",
    caliber: "7.62x54mmR",
    blurb: "One shot, one kill. Pair it with a high-power scope.",
    model: "sniper",
    interval: 1.15,
    damage: 125,
    hipSpread: 5,
    adsSpread: 0.02,
    recoil: 3.5,
    recoilH: 0.4,
    mag: 5,
    reserve: 25,
    maxReserve: 40,
    reload: 2.9,
    adsFov: 50,
    adsTime: 0.22,
    headMult: 3,
    falloff: 400,
    speedMul: 0.85,
    sound: "sniper",
    anchor: [0.0065, 0.222, 0.0],
    muzzle: [0, 0.16, 0.89],
    eject: [-0.02, 0.15, 0.07],
    gripR: [0, 0.09, -0.07],
    gripL: [0, 0.145, 0.25],
    hipTarget: [0.17, -0.26, -0.42],
    ironRelief: 0.1,
    mount: { x: 0.0065, y: 0.183, z: -0.01, rail: true },
    hide: ["Scope"],
    optics: ["scope6", "scope10", "acog", "reddot"],
    defaultOptic: "scope10",
    moverNode: "Bolt",
    moverKind: "bolt",
  },
  /* ------------------------------ secondaries */
  {
    ...common,
    id: "pistol",
    name: "PM SERVICE PISTOL",
    slot: "secondary",
    kind: "pistol",
    caliber: "9x18mm",
    blurb: "Reliable sidearm with a snappy reload.",
    model: "pistol",
    interval: 0.13,
    damage: 30,
    hipSpread: 1.8,
    adsSpread: 0.3,
    recoil: 1.2,
    recoilH: 0.3,
    mag: 15,
    reserve: 75,
    maxReserve: 150,
    reload: 1.5,
    adsFov: 62,
    adsTime: 0.1,
    headMult: 2.5,
    falloff: 35,
    speedMul: 1.05,
    sound: "pistol",
    anchor: [0.0015, 0.135, -0.08],
    muzzle: [0, 0.115, 0.125],
    eject: [-0.014, 0.12, -0.02],
    gripR: [0, 0.06, -0.065],
    gripL: [0, 0.0, -0.06],
    handRotX: -0.2,
    hipTarget: [0.14, -0.2, -0.43],
    ironRelief: 0.27,
    mount: { x: 0.0015, y: 0.131, z: -0.07, rail: false },
    hide: [],
    optics: ["iron", "reflex", "reddot"],
    defaultOptic: "iron",
    magNode: "Magazine",
    moverNode: "Slide",
    moverKind: "slide",
    flash: 0.65,
  },
  {
    ...common,
    id: "revolver",
    name: "R-44 MAGNUM",
    slot: "secondary",
    kind: "pistol",
    caliber: ".44 Magnum",
    blurb: "Hand cannon. Slow, loud and brutal.",
    model: "revolver",
    interval: 0.42,
    damage: 62,
    hipSpread: 2.4,
    adsSpread: 0.25,
    recoil: 3.2,
    recoilH: 0.5,
    mag: 6,
    reserve: 36,
    maxReserve: 60,
    reload: 2.4,
    adsFov: 60,
    adsTime: 0.12,
    headMult: 2.6,
    falloff: 55,
    speedMul: 1.0,
    sound: "pistol",
    anchor: [0, 0.1, 0.0],
    muzzle: [0, 0.062, 0.272],
    eject: [-0.01, 0.07, 0.05],
    gripR: [0, -0.02, -0.02],
    gripL: [0, -0.04, -0.03],
    handRotX: -0.2,
    hipTarget: [0.14, -0.2, -0.43],
    ironRelief: 0.27,
    mount: { x: 0, y: 0.1, z: -0.02, rail: true },
    hide: [],
    optics: ["iron", "reflex", "reddot"],
    defaultOptic: "iron",
    fit: { rotY: -Math.PI / 2, scale: 0.15, offset: [0, 0, 0] },
    flash: 0.8,
  },
  /* ------------------------------ melee */
  meleeDef("knife", "KA-BAR COMBAT KNIFE", "Fast, light and silent. Mobility bonus.", 55, 0.5, 2.3, 1.14, 0.7),
  meleeDef("tomahawk", "TACTICAL TOMAHAWK", "Heavy chopping swings that hit hard.", 80, 0.82, 2.5, 1.06, 1.2),
  meleeDef("machete", "JUNGLE MACHETE", "Long reach, strong slashes.", 66, 0.66, 2.9, 1.08, 1.0),
];

export const WEAPON_BY_ID = new Map(WEAPONS.map((w) => [w.id, w]));
export const weaponIndex = (id: string) => Math.max(0, WEAPONS.findIndex((w) => w.id === id));
export const bySlot = (s: Slot) => WEAPONS.filter((w) => w.slot === s);

/* ----------------------------------------------------------------- loadout */
export interface Loadout {
  primary: string;
  secondary: string;
  melee: string;
  optics: Record<string, OpticId>;
}
export const DEFAULT_LOADOUT: Loadout = { primary: "rifle", secondary: "pistol", melee: "knife", optics: {} };
const LKEY = "irondust_loadout_v1";

export function sanitizeLoadout(l: Partial<Loadout> | null | undefined): Loadout {
  const pick = (slot: Slot, id: unknown, fb: string) => (typeof id === "string" && WEAPON_BY_ID.get(id)?.slot === slot ? id : fb);
  const out: Loadout = {
    primary: pick("primary", l?.primary, DEFAULT_LOADOUT.primary),
    secondary: pick("secondary", l?.secondary, DEFAULT_LOADOUT.secondary),
    melee: pick("melee", l?.melee, DEFAULT_LOADOUT.melee),
    optics: {},
  };
  for (const id of [out.primary, out.secondary, out.melee]) {
    const d = WEAPON_BY_ID.get(id)!;
    const o = l?.optics?.[id];
    out.optics[id] = o && d.optics.includes(o) ? o : d.defaultOptic;
  }
  return out;
}
export function loadLoadout(): Loadout {
  try {
    const raw = localStorage.getItem(LKEY);
    if (raw) return sanitizeLoadout(JSON.parse(raw));
  } catch {
    /* ignore */
  }
  return sanitizeLoadout(null);
}
export function saveLoadout(l: Loadout) {
  try {
    localStorage.setItem(LKEY, JSON.stringify(l));
  } catch {
    /* ignore */
  }
}
export function loadoutWeapons(l: Loadout): { def: WeaponDef; optic: OpticId }[] {
  return [l.primary, l.secondary, l.melee].map((id) => {
    const def = WEAPON_BY_ID.get(id)!;
    return { def, optic: l.optics[id] ?? def.defaultOptic };
  });
}

/* ------------------------------------------------------------------ optics */
export interface OpticDef {
  id: OpticId;
  name: string;
  desc: string;
  zoom: string;
  fovMul: number;
  /** full-screen scope picture while aiming */
  overlay: boolean;
  /** height of the optical axis above the rail */
  axisH: number;
  /** z of the rear lens relative to the optic origin */
  eyeZ: number;
  /** camera distance behind the rear lens when aiming */
  relief: number;
  build?: (g: THREE.Group) => void;
}

let MT: ReturnType<typeof makeMats> | null = null;
function makeMats() {
  const std = (color: number, metalness: number, roughness: number) => {
    const m = new THREE.MeshStandardMaterial({ color, metalness, roughness, envMapIntensity: 1.35 });
    enhanceWeaponMaterial(m);
    return m;
  };
  const glass = (color: number, opacity: number) => new THREE.MeshPhysicalMaterial({ color, metalness: 0.0, roughness: 0.03, transparent: true, opacity, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.1, depthWrite: false, side: THREE.DoubleSide });
  const tex = (draw: (c: CanvasRenderingContext2D) => void) => {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 128;
    const c = cv.getContext("2d")!;
    draw(c);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const ret = (map: THREE.Texture) => new THREE.MeshBasicMaterial({ map, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  const glow = (c: CanvasRenderingContext2D, x: number, y: number, r: number, col: string) => {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(0.25, col);
    g.addColorStop(1, "rgba(255,0,0,0)");
    c.fillStyle = g;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  };
  return {
    black: std(0x17181a, 0.82, 0.42),
    anod: std(0x26282b, 0.9, 0.34),
    steel: std(0x8d9296, 1, 0.3),
    rubber: std(0x101112, 0, 0.92),
    brass: std(0xb08d3a, 0.95, 0.3),
    glassBlue: glass(0x8fb4d4, 0.06),
    glassGreen: glass(0x58d27a, 0.1),
    glassPurple: glass(0xa06cff, 0.1),
    dot: ret(tex((c) => glow(c, 64, 64, 60, "#ff2a1a"))),
    holo: ret(
      tex((c) => {
        c.strokeStyle = "#ff3a22";
        c.lineWidth = 5;
        c.shadowColor = "#ff2a1a";
        c.shadowBlur = 8;
        c.beginPath();
        c.arc(64, 64, 46, 0, Math.PI * 2);
        c.stroke();
        for (let a = 0; a < 4; a++) {
          c.beginPath();
          c.moveTo(64 + Math.cos((a * Math.PI) / 2) * 46, 64 + Math.sin((a * Math.PI) / 2) * 46);
          c.lineTo(64 + Math.cos((a * Math.PI) / 2) * 56, 64 + Math.sin((a * Math.PI) / 2) * 56);
          c.stroke();
        }
        glow(c, 64, 64, 11, "#ff2a1a");
      })
    ),
    chevron: ret(
      tex((c) => {
        c.strokeStyle = "#ffb020";
        c.lineWidth = 6;
        c.shadowColor = "#ff8a00";
        c.shadowBlur = 8;
        c.beginPath();
        c.moveTo(34, 86);
        c.lineTo(64, 56);
        c.lineTo(94, 86);
        c.stroke();
        c.beginPath();
        c.moveTo(24, 56);
        c.lineTo(104, 56);
        c.lineWidth = 2.5;
        c.stroke();
      })
    ),
  };
}
const M = () => (MT ??= makeMats());

function cylZ(g: THREE.Object3D, rFront: number, rBack: number, len: number, mat: THREE.Material, z: number, y: number, x = 0, seg = 28) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rFront, rBack, len, seg, 1), mat);
  m.rotation.x = Math.PI / 2; // +Y (radiusTop) -> +Z (front)
  m.position.set(x, y, z);
  g.add(m);
  return m;
}

const dsCache = new Map<THREE.Material, THREE.Material>();
/** double-sided twin of a material so hollow tubes show their inner walls */
function dbl(m: THREE.Material) {
  let d = dsCache.get(m);
  if (!d) {
    d = m.clone();
    d.side = THREE.DoubleSide;
    if ((d as THREE.MeshStandardMaterial).isMeshStandardMaterial) enhanceWeaponMaterial(d as THREE.MeshStandardMaterial);
    dsCache.set(m, d);
  }
  return d;
}
/** hollow (open-ended) tube along Z so the shooter can look straight through the optic */
function tubeZ(g: THREE.Object3D, rFront: number, rBack: number, len: number, mat: THREE.Material, z: number, y: number, x = 0, seg = 36) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rFront, rBack, len, seg, 1, true), dbl(mat));
  m.rotation.x = Math.PI / 2;
  m.position.set(x, y, z);
  g.add(m);
  return m;
}
/** flat annulus (lens rim / bezel) facing along Z */
function ringZ(g: THREE.Object3D, rIn: number, rOut: number, mat: THREE.Material, z: number, y: number, x = 0) {
  const m = new THREE.Mesh(new THREE.RingGeometry(rIn, rOut, 40), dbl(mat));
  m.position.set(x, y, z);
  g.add(m);
  return m;
}
function cylY(g: THREE.Object3D, r: number, h: number, mat: THREE.Material, x: number, y: number, z: number, seg = 16) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat);
  m.position.set(x, y, z);
  g.add(m);
  return m;
}
function cylX(g: THREE.Object3D, r: number, w: number, mat: THREE.Material, x: number, y: number, z: number, seg = 16) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, seg), mat);
  m.rotation.z = Math.PI / 2;
  m.position.set(x, y, z);
  g.add(m);
  return m;
}
function bx(g: THREE.Object3D, w: number, h: number, l: number, mat: THREE.Material, x: number, y: number, z: number) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), mat);
  m.position.set(x, y, z);
  g.add(m);
  return m;
}
/** flat lens disc facing the shooter (back) or the target */
function disc(g: THREE.Object3D, r: number, mat: THREE.Material, x: number, y: number, z: number, back: boolean) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 24), mat);
  m.position.set(x, y, z);
  if (back) m.rotation.y = Math.PI;
  m.renderOrder = 5;
  g.add(m);
  return m;
}
function reticle(g: THREE.Object3D, mat: THREE.Material, size: number, y: number, z: number) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
  m.position.set(0, y, z);
  m.rotation.y = Math.PI;
  m.renderOrder = 10;
  g.add(m);
}
function footing(g: THREE.Object3D, w: number, len: number, h: number, z = 0) {
  const m = M();
  const f = new THREE.Group();
  bx(f, w, h, len, m.anod, 0, h / 2, 0);
  for (const s of [-1, 1]) bx(f, 0.004, h * 0.55, len * 0.96, m.black, s * (w / 2 - 0.001), h * 0.3, 0);
  bx(f, 0.008, 0.008, 0.012, m.black, w / 2 + 0.004, h + 0.002, -len * 0.25);
  f.position.z = z;
  g.add(f);
}
function turrets(g: THREE.Object3D, y: number, r: number, z: number) {
  const m = M();
  cylY(g, 0.0065, 0.014, m.anod, 0, y + r + 0.005, z);
  cylY(g, 0.0075, 0.004, m.black, 0, y + r + 0.0125, z);
  cylX(g, 0.0065, 0.014, m.anod, r + 0.005, y, z);
  cylX(g, 0.0075, 0.004, m.black, r + 0.0125, y, z);
}

export const OPTICS: OpticDef[] = [
  { id: "iron", name: "Iron Sights", desc: "Factory sights. Fast and fault-free.", zoom: "1x", fovMul: 1, overlay: false, axisH: 0, eyeZ: 0, relief: 0 },
  {
    id: "reddot",
    name: "Red Dot",
    desc: "Compact tube sight with a crisp 2 MOA dot.",
    zoom: "1x",
    fovMul: 0.96,
    overlay: false,
    axisH: 0.034,
    eyeZ: -0.053,
    relief: 0.3,
    build(g) {
      const m = M();
      footing(g, 0.026, 0.07, 0.018);
      const y = 0.034;
      tubeZ(g, 0.0155, 0.0155, 0.07, m.anod, 0, y);
      tubeZ(g, 0.0185, 0.0165, 0.02, m.anod, 0.045, y);
      tubeZ(g, 0.0142, 0.0158, 0.018, m.anod, -0.044, y);
      ringZ(g, 0.0125, 0.0158, m.black, -0.0532, y);
      ringZ(g, 0.0158, 0.0188, m.black, 0.0552, y);
      disc(g, 0.0125, m.glassBlue, 0, y, -0.0531, true);
      disc(g, 0.0165, m.glassPurple, 0, y, 0.0545, false);
      reticle(g, m.dot, 0.0065, y, -0.0505);
      turrets(g, y, 0.0155, 0.005);
      cylX(g, 0.0045, 0.006, m.steel, -0.0175, y + 0.001, 0.0);
    },
  },
  {
    id: "holo",
    name: "Holographic",
    desc: "Open-window sight with a ring-and-dot reticle.",
    zoom: "1x",
    fovMul: 0.94,
    overlay: false,
    axisH: 0.039,
    eyeZ: -0.0425,
    relief: 0.3,
    build(g) {
      const m = M();
      footing(g, 0.03, 0.07, 0.012);
      const L = 0.085;
      bx(g, 0.046, 0.012, L, m.black, 0, 0.018, 0);
      bx(g, 0.046, 0.013, L, m.black, 0, 0.0635, 0);
      for (const s of [-1, 1]) bx(g, 0.006, 0.056, L, m.black, s * 0.0205, 0.04, 0);
      bx(g, 0.03, 0.004, 0.02, m.rubber, 0, 0.0715, -0.02);
      const gy = 0.039;
      for (const z of [-0.0408, 0.0408]) {
        const p = new THREE.Mesh(new THREE.PlaneGeometry(0.035, 0.037), m.glassBlue);
        p.position.set(0, gy, z);
        p.renderOrder = 5;
        g.add(p);
      }
      reticle(g, m.holo, 0.028, gy, -0.039);
      bx(g, 0.004, 0.004, 0.006, m.steel, 0.0, 0.0715, 0.03);
      cylX(g, 0.004, 0.008, m.rubber, 0.0255, 0.05, -0.02);
    },
  },
  {
    id: "reflex",
    name: "Mini Reflex",
    desc: "Low-profile open reflex. Great on pistols and SMGs.",
    zoom: "1x",
    fovMul: 0.97,
    overlay: false,
    axisH: 0.0185,
    eyeZ: -0.02,
    relief: 0.28,
    build(g) {
      const m = M();
      bx(g, 0.028, 0.005, 0.054, m.anod, 0, 0.0025, 0);
      for (const s of [-1, 1]) bx(g, 0.003, 0.026, 0.05, m.black, s * 0.0125, 0.017, 0);
      bx(g, 0.028, 0.004, 0.028, m.black, 0, 0.0305, -0.011);
      bx(g, 0.028, 0.004, 0.01, m.black, 0, 0.007, -0.022);
      const gl = new THREE.Mesh(new THREE.PlaneGeometry(0.022, 0.022), m.glassGreen);
      gl.position.set(0, 0.0185, 0.0225);
      gl.rotation.x = -0.14;
      gl.renderOrder = 5;
      g.add(gl);
      reticle(g, m.dot, 0.0065, 0.0185, 0.01);
      cylY(g, 0.0035, 0.004, m.steel, 0, 0.0055, -0.015);
      bx(g, 0.02, 0.006, 0.006, m.black, 0, 0.0075, 0.0265);
    },
  },
  {
    id: "acog",
    name: "ACOG 4x",
    desc: "Fixed 4x combat scope with an illuminated chevron.",
    zoom: "4x",
    fovMul: 0.38,
    overlay: true,
    axisH: 0.0405,
    eyeZ: -0.075,
    relief: 0.11,
    build(g) {
      const m = M();
      footing(g, 0.028, 0.08, 0.016);
      const y = 0.0405;
      bx(g, 0.03, 0.014, 0.07, m.anod, 0, 0.0215, 0);
      tubeZ(g, 0.0155, 0.0155, 0.09, m.anod, 0, y);
      tubeZ(g, 0.0165, 0.0165, 0.03, m.anod, -0.06, y);
      tubeZ(g, 0.0215, 0.0175, 0.04, m.anod, 0.065, y);
      tubeZ(g, 0.019, 0.019, 0.014, m.rubber, -0.03, y);
      ringZ(g, 0.0125, 0.0166, m.black, -0.0753, y);
      ringZ(g, 0.0195, 0.0225, m.black, 0.0853, y);
      disc(g, 0.0125, m.glassBlue, 0, y, -0.0752, true);
      disc(g, 0.0195, m.glassGreen, 0, y, 0.0848, false);
      reticle(g, m.chevron, 0.016, y, -0.0735);
      cylZ(g, 0.0025, 0.0025, 0.085, m.brass, 0.005, y + 0.0215);
      bx(g, 0.012, 0.01, 0.014, m.anod, 0, y + 0.0185, 0.052);
      turrets(g, y, 0.0155, -0.012);
    },
  },
  {
    id: "scope6",
    name: "Scope 6x",
    desc: "Variable-power DMR scope with a duplex reticle.",
    zoom: "6x",
    fovMul: 0.27,
    overlay: true,
    axisH: 0.042,
    eyeZ: -0.145,
    relief: 0.07,
    build(g) {
      const m = M();
      const y = 0.042;
      tubeZ(g, 0.0155, 0.0155, 0.2, m.black, 0, y);
      tubeZ(g, 0.0155, 0.0215, 0.045, m.black, -0.1225, y);
      tubeZ(g, 0.0285, 0.0155, 0.07, m.black, 0.135, y);
      ringZ(g, 0.0262, 0.0295, m.anod, 0.1705, y);
      ringZ(g, 0.0145, 0.0215, m.anod, -0.1452, y);
      tubeZ(g, 0.0195, 0.0195, 0.034, m.rubber, -0.07, y);
      for (const z of [-0.045, 0.055]) {
        tubeZ(g, 0.0215, 0.0215, 0.016, m.anod, z, y);
        footing(g, 0.026, 0.02, 0.022, z);
        bx(g, 0.03, 0.008, 0.016, m.anod, 0, 0.026, z);
      }
      disc(g, 0.0145, m.glassBlue, 0, y, -0.1453, true);
      disc(g, 0.0262, m.glassPurple, 0, y, 0.1702, false);
      turrets(g, y, 0.0155, 0.0);
      cylX(g, 0.013, 0.01, m.anod, 0.026, y, 0.07);
    },
  },
  {
    id: "scope10",
    name: "Scope 10x",
    desc: "Long-range precision scope. Deadly at distance.",
    zoom: "10x",
    fovMul: 0.17,
    overlay: true,
    axisH: 0.0475,
    eyeZ: -0.16,
    relief: 0.07,
    build(g) {
      const m = M();
      const y = 0.0475;
      tubeZ(g, 0.0175, 0.0175, 0.24, m.black, 0, y);
      tubeZ(g, 0.0175, 0.0235, 0.05, m.black, -0.145, y);
      tubeZ(g, 0.0335, 0.0175, 0.09, m.black, 0.15, y);
      tubeZ(g, 0.0345, 0.0345, 0.045, m.black, 0.2, y);
      ringZ(g, 0.0315, 0.0345, m.anod, 0.2225, y);
      ringZ(g, 0.0155, 0.0235, m.anod, -0.1702, y);
      tubeZ(g, 0.021, 0.021, 0.04, m.rubber, -0.085, y);
      for (const z of [-0.06, 0.06]) {
        tubeZ(g, 0.0235, 0.0235, 0.018, m.anod, z, y);
        footing(g, 0.028, 0.024, 0.026, z);
        bx(g, 0.032, 0.012, 0.018, m.anod, 0, 0.028, z);
      }
      disc(g, 0.0155, m.glassBlue, 0, y, -0.1703, true);
      disc(g, 0.0315, m.glassPurple, 0, y, 0.2224, false);
      turrets(g, y, 0.0175, 0.0);
      cylX(g, 0.02, 0.012, m.anod, 0.03, y, 0.05);
      cylX(g, 0.021, 0.004, m.rubber, 0.038, y, 0.05);
    },
  },
];
export const OPTIC_BY_ID = new Map(OPTICS.map((o) => [o.id, o]));
export const opticIndex = (id: OpticId) => Math.max(0, OPTICS.findIndex((o) => o.id === id));

/* ------------------------------------------------------------------- melee */
const B_BLADE = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0));
const B_HEAD = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0));

/** extrude a 2D outline: 'blade' maps shape-x up the grip (+Y) with the edge forward (+Z), 'head' maps shape-x forward (+Z) and shape-y up (+Y) */
function outline(pts: [number, number][], depth: number, mat: THREE.Material, basis: THREE.Matrix4, y0: number) {
  const sh = new THREE.Shape();
  pts.forEach(([x, y], i) => (i ? sh.lineTo(x, y) : sh.moveTo(x, y)));
  sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: depth * 0.4, bevelSize: depth * 0.45, bevelSegments: 1, steps: 1 });
  geo.translate(0, 0, -depth / 2);
  geo.applyMatrix4(basis);
  geo.translate(0, y0, 0);
  return new THREE.Mesh(geo, mat);
}

/** Melee models are authored with the grip axis along +Y (the hand wraps around it), edge facing forward (+Z), then pitched forward. */
function buildMelee(id: string): THREE.Group {
  const steel = new THREE.MeshStandardMaterial({ color: 0xc3c8cc, metalness: 1, roughness: 0.24, envMapIntensity: 1.6 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2a2d30, metalness: 0.9, roughness: 0.4, envMapIntensity: 1.3 });
  const leather = new THREE.MeshStandardMaterial({ color: 0x43301f, metalness: 0, roughness: 0.78 });
  const leather2 = new THREE.MeshStandardMaterial({ color: 0x2c1f14, metalness: 0, roughness: 0.82 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x7a5230, metalness: 0, roughness: 0.62 });
  const poly = new THREE.MeshStandardMaterial({ color: 0x141516, metalness: 0.05, roughness: 0.7 });
  [steel, dark, leather, leather2, wood, poly].forEach(enhanceWeaponMaterial);
  const g = new THREE.Group();
  const tilt = new THREE.Group();
  tilt.rotation.x = 0.5;
  g.add(tilt);
  const cyl = (rt: number, rb: number, h: number, mat: THREE.Material, y: number, sx = 1, sz = 1) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, 18), mat);
    m.position.y = y;
    m.scale.set(sx, 1, sz);
    tilt.add(m);
    return m;
  };
  if (id === "knife") {
    const pts: [number, number][] = [
      [0, 0.016],
      [0.1, 0.016],
      [0.145, 0.014],
      [0.178, 0.006],
      [0.2, -0.003],
      [0.182, -0.011],
      [0.12, -0.016],
      [0.02, -0.016],
      [0, -0.012],
    ];
    tilt.add(outline(pts, 0.0032, steel, B_BLADE, 0.045));
    for (const s of [-1, 1]) {
      const f = new THREE.Mesh(new THREE.BoxGeometry(0.0007, 0.12, 0.004), dark);
      f.position.set(s * 0.0022, 0.12, -0.004);
      tilt.add(f);
    }
    const gd = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.01, 0.046), dark);
    gd.position.set(0, 0.044, 0);
    tilt.add(gd);
    for (let i = 0; i < 7; i++) cyl(0.0128, 0.0128, 0.0125, i % 2 ? leather2 : leather, 0.037 - i * 0.0125 - 0.0063);
    cyl(0.0145, 0.012, 0.013, steel, -0.056);
  } else if (id === "machete") {
    const pts: [number, number][] = [
      [0, 0.022],
      [0.25, 0.026],
      [0.37, 0.034],
      [0.4, 0.028],
      [0.385, 0.0],
      [0.3, -0.012],
      [0.02, -0.016],
      [0, -0.01],
    ];
    tilt.add(outline(pts, 0.0034, steel, B_BLADE, 0.04));
    const gd = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.008, 0.05), dark);
    gd.position.set(0, 0.036, 0);
    tilt.add(gd);
    cyl(0.0145, 0.0165, 0.108, poly, -0.016, 0.82, 1.1);
    for (const y of [-0.04, 0.008]) {
      const rv = new THREE.Mesh(new THREE.CylinderGeometry(0.0028, 0.0028, 0.03, 8), steel);
      rv.rotation.z = Math.PI / 2;
      rv.position.set(0, y, 0);
      tilt.add(rv);
    }
    const lan = new THREE.Mesh(new THREE.TorusGeometry(0.009, 0.0022, 8, 14), dark);
    lan.position.set(0, -0.074, 0);
    lan.rotation.y = Math.PI / 2;
    tilt.add(lan);
  } else {
    cyl(0.0155, 0.0135, 0.36, wood, 0.07, 0.8, 1);
    const hp: [number, number][] = [
      [0, 0.02],
      [0.03, 0.026],
      [0.055, 0.075],
      [0.078, 0.07],
      [0.086, 0.0],
      [0.078, -0.07],
      [0.055, -0.075],
      [0.03, -0.026],
      [0, -0.02],
      [-0.012, -0.01],
      [-0.03, -0.012],
      [-0.034, 0.012],
      [-0.012, 0.01],
    ];
    tilt.add(outline(hp, 0.012, steel, B_HEAD, 0.2));
    cyl(0.0175, 0.0175, 0.07, leather2, -0.06, 0.85, 1);
    cyl(0.014, 0.017, 0.012, dark, -0.118);
  }
  g.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) mesh.frustumCulled = false;
  });
  return g;
}

/* --------------------------------------------------------------- gun model */
export interface GunModel {
  root: THREE.Group;
  mag?: THREE.Object3D;
  mover?: THREE.Object3D;
  /** ADS eye point in model space */
  eye: THREE.Vector3;
  relief: number;
  optic: OpticDef;
}

function tuneThirdParty(root: THREE.Object3D) {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mat = (mesh.material as THREE.MeshStandardMaterial).clone();
    const n = (mesh.name || o.name).toLowerCase();
    if (n.includes("metal")) {
      mat.metalness = 0.9;
      mat.roughness = n.includes("dark") ? 0.42 : n.includes("light") ? 0.24 : 0.32;
    } else if (n.includes("wood")) {
      mat.metalness = 0;
      mat.roughness = 0.6;
    } else {
      mat.metalness = 0.55;
      mat.roughness = 0.48;
    }
    mat.envMapIntensity = 1.4;
    mesh.material = mat;
  });
}

/**
 * Builds a gun (or melee weapon) in model space with the selected optic mounted and the matching
 * iron sights hidden. `eye` is the exact point the camera sits behind when aiming, which makes
 * ADS alignment automatic for every gun / optic combination.
 */
export function buildGunModel(def: WeaponDef, opticId: OpticId, shadow = false): GunModel {
  const optic = OPTIC_BY_ID.get(def.optics.includes(opticId) ? opticId : def.defaultOptic)!;
  const root = new THREE.Group();
  if (def.kind === "melee") {
    root.add(buildMelee(def.model));
    return { root, eye: new THREE.Vector3(...def.anchor), relief: def.ironRelief, optic };
  }
  const inner = cloneModel(def.model as ModelName);
  if (def.fit) {
    tuneThirdParty(inner);
    const holder = new THREE.Group();
    inner.rotation.y = def.fit.rotY;
    inner.scale.setScalar(def.fit.scale);
    holder.add(inner);
    holder.position.set(...def.fit.offset);
    root.add(holder);
  } else root.add(inner);
  prepGun(root, shadow);
  const withOptic = optic.id !== "iron";
  const hideList = withOptic || def.kind === "sniper" ? def.hide : [];
  if (hideList.length) {
    root.traverse((o) => {
      if (o.name && hideList.some((h) => o.name === h || (h.length > 4 && o.name.startsWith(h)))) o.visible = false;
    });
  }
  const find = (n?: string) => (n ? (root.getObjectByName(n) ?? undefined) : undefined);
  const eye = new THREE.Vector3(...def.anchor);
  let relief = def.ironRelief;
  if (withOptic && optic.build) {
    const g = new THREE.Group();
    optic.build(g);
    g.position.set(def.mount.x, def.mount.y, def.mount.z - optic.eyeZ); // rear lens lands on the mount z
    g.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = shadow;
        mesh.frustumCulled = false;
      }
    });
    root.add(g);
    if (def.mount.rail) {
      const m = M();
      const z0 = def.mount.z - 0.02;
      const len = optic.overlay ? 0.17 : 0.13;
      const rail = new THREE.Group();
      bx(rail, 0.022, 0.006, len, m.anod, def.mount.x, def.mount.y - 0.003, z0 + len / 2);
      for (let i = 0; i < Math.floor(len / 0.012); i++) bx(rail, 0.026, 0.0025, 0.005, m.black, def.mount.x, def.mount.y - 0.0045, z0 + 0.004 + i * 0.012);
      root.add(rail);
    }
    eye.set(def.mount.x, def.mount.y + optic.axisH, def.mount.z);
    relief = optic.relief;
  }
  return { root, mag: find(def.magNode), mover: find(def.moverNode), eye, relief, optic };
}
