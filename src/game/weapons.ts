import * as THREE from "three";
import { cloneModel, prepGun } from "./assets";
import type { Textures } from "./textures";
import { CHARACTERS, SKIN_TONES, type Profile } from "./profile";
import { buildGunModel, type OpticDef, type OpticId, type WeaponDef } from "./arsenal";

export { WEAPONS, type WeaponDef } from "./arsenal";

export interface View {
  group: THREE.Group;
  inner: THREE.Object3D;
  muzzle: THREE.Object3D;
  eject: THREE.Object3D;
  flash: THREE.Group;
  mag?: THREE.Object3D;
  magBase?: THREE.Vector3;
  mover?: THREE.Object3D; // slide / pump / bolt
  moverBase?: THREE.Vector3;
  moverKind?: "slide" | "pump" | "bolt" | "carrier";
  lhand: THREE.Group;
  lhandBase: THREE.Vector3;
  rhand: THREE.Group;
  scopeParts: THREE.Object3D[];
  optic: OpticDef;
  hipPos: [number, number, number];
  adsPos: [number, number, number];
}

export interface HandMats {
  glove: THREE.Material;
  pad: THREE.Material;
  sleeve: THREE.Material;
  flash: THREE.Material;
  core: THREE.Material;
}

export function makeHandMats(T: Textures): HandMats {
  return {
    glove: new THREE.MeshStandardMaterial({ color: 0xe0ac7e, roughness: 0.62, metalness: 0.0, envMapIntensity: 0.9 }),
    pad: new THREE.MeshStandardMaterial({ color: 0xc88f66, roughness: 0.7, metalness: 0 }),
    sleeve: new THREE.MeshStandardMaterial({ color: 0x4a5233, roughness: 0.95 }),
    flash: new THREE.MeshBasicMaterial({ map: T.flash, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }),
    core: new THREE.MeshBasicMaterial({ map: T.soft, color: 0xffe6b0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }),
  };
}

/**
 * First-person hands copy the selected character: soldiers have bare skin hands in their skin tone
 * and camo sleeves in their outfit colour; hard-suit characters have armoured gauntlets in suit colours.
 */
export function applyHandProfile(mt: HandMats, p: Profile) {
  const def = CHARACTERS.find((c) => c.id === p.character) ?? CHARACTERS[0];
  const g = mt.glove as THREE.MeshStandardMaterial,
    pd = mt.pad as THREE.MeshStandardMaterial,
    sl = mt.sleeve as THREE.MeshStandardMaterial;
  if (def.model === "soldier") {
    const skin = new THREE.Color(SKIN_TONES[p.skin] ?? SKIN_TONES[1]);
    g.color.copy(skin);
    g.emissive.copy(skin).multiplyScalar(0.07); // cheap subsurface warmth
    g.roughness = 0.62;
    g.metalness = 0;
    pd.color.copy(skin).multiplyScalar(0.84);
    pd.metalness = 0;
    sl.color.set(p.colors.primary).lerp(new THREE.Color(1, 1, 1), 0.3);
    sl.metalness = 0;
    sl.roughness = 0.95;
  } else {
    g.color.set(p.colors.gear).lerp(new THREE.Color(1, 1, 1), 0.12);
    g.emissive.set(0x000000);
    g.metalness = 0.65;
    g.roughness = 0.38;
    pd.color.set(p.colors.secondary);
    pd.metalness = 0.5;
    sl.color.set(p.colors.primary);
    sl.metalness = 0.55;
    sl.roughness = 0.4;
  }
}

function boxm(g: THREE.Object3D, w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z);
  g.add(mesh);
}

function limb(g: THREE.Object3D, a: number[], b: number[], r: number, m: THREE.Material) {
  const va = new THREE.Vector3(...a),
    vb = new THREE.Vector3(...b);
  const dir = vb.clone().sub(va);
  const len = dir.length();
  const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(0.001, len - r * 2), 4, 10), m);
  mesh.position.copy(va).add(vb).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  g.add(mesh);
}

function rightHand(mt: HandMats, rotX: number) {
  const j = new THREE.Group();
  j.rotation.x = rotX;
  boxm(j, 0.044, 0.07, 0.03, mt.glove, 0.004, 0, 0.027);
  boxm(j, 0.046, 0.02, 0.034, mt.pad, 0.004, 0.035, 0.022);
  for (let e = 0; e < 3; e++) {
    const s = 0.022 - e * 0.026;
    limb(j, [0.02, s, 0.03], [0.022, s, -0.03], 0.0125, mt.glove);
    limb(j, [0.022, s, -0.03], [-0.012, s, -0.042], 0.0115, mt.glove);
  }
  limb(j, [0.018, 0.047, 0.02], [0.012, 0.05, -0.04], 0.0105, mt.glove);
  limb(j, [0.012, 0.05, -0.04], [0.005, 0.034, -0.062], 0.0098, mt.glove);
  limb(j, [-0.016, 0.03, 0.03], [-0.026, 0.045, -0.02], 0.0125, mt.glove);
  limb(j, [-0.026, 0.045, -0.02], [-0.02, 0.06, -0.05], 0.011, mt.glove);
  limb(j, [0.006, -0.025, 0.04], [0.04, -0.12, 0.34], 0.036, mt.glove);
  limb(j, [0.036, -0.1, 0.17], [0.13, -0.2, 0.6], 0.045, mt.sleeve);
  return j;
}

function leftHand(mt: HandMats) {
  const v = new THREE.Group();
  boxm(v, 0.052, 0.034, 0.09, mt.glove, 0, -0.038, 0);
  boxm(v, 0.05, 0.012, 0.085, mt.pad, 0, -0.056, 0);
  for (let j = 0; j < 4; j++) {
    const e = 0.036 - j * 0.024;
    limb(v, [0.02, -0.04, e], [0.036, 0, e], 0.0112, mt.glove);
    limb(v, [0.036, 0, e], [0.012, 0.026, e], 0.0106, mt.glove);
  }
  limb(v, [-0.02, -0.03, 0.04], [-0.034, -0.002, 0.012], 0.0125, mt.glove);
  limb(v, [-0.034, -0.002, 0.012], [-0.022, 0.02, -0.012], 0.011, mt.glove);
  limb(v, [-0.004, -0.045, 0.05], [-0.07, -0.1, 0.2], 0.036, mt.glove);
  limb(v, [-0.06, -0.09, 0.15], [-0.24, -0.24, 0.62], 0.046, mt.sleeve);
  return v;
}

function flashGroup(mt: HandMats, scale: number) {
  const g = new THREE.Group();
  const p = new THREE.PlaneGeometry(0.22, 0.22);
  g.add(new THREE.Mesh(p, mt.flash));
  const q = new THREE.PlaneGeometry(0.34, 0.1);
  const a = new THREE.Mesh(q, mt.flash);
  a.rotation.y = Math.PI / 2;
  a.position.z = -0.12;
  g.add(a);
  const b = new THREE.Mesh(q, mt.flash);
  b.rotation.set(Math.PI / 2, Math.PI / 2, 0);
  b.position.z = -0.12;
  g.add(b);
  // hot core + soft bloom halo + forward streak: reads as a real multi-layer muzzle blast
  const core = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.13), mt.core);
  core.position.z = 0.01;
  g.add(core);
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), mt.core);
  halo.position.z = -0.01;
  g.add(halo);
  const streak = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.5), mt.flash);
  streak.rotation.set(Math.PI / 2, 0, 0);
  streak.position.z = -0.25;
  g.add(streak);
  g.scale.setScalar(scale);
  g.visible = false;
  return g;
}

export function buildView(def: WeaponDef, mt: HandMats, opticId: OpticId = def.defaultOptic): View {
  const A = def.anchor;
  const P = (x: number, y: number, z: number) => new THREE.Vector3(A[0] - x, y - A[1], A[2] - z);
  const group = new THREE.Group();
  const gm = buildGunModel(def, opticId);
  const inner = gm.root;
  inner.rotation.y = Math.PI;
  const o = P(0, 0, 0);
  inner.position.set(o.x, o.y, o.z);
  group.add(inner);

  // camera-space poses derived from the model: hip pose puts the grip hand at a standard spot,
  // aim pose puts the sight's eye point exactly on the camera axis
  const gp = P(...def.gripR);
  const hipPos: [number, number, number] = [def.hipTarget[0] - gp.x, def.hipTarget[1] - gp.y, def.hipTarget[2] - gp.z];
  const ev = P(gm.eye.x, gm.eye.y, gm.eye.z);
  const adsPos: [number, number, number] = [-ev.x, -ev.y, -gm.relief - ev.z];

  const view: View = {
    group,
    inner,
    muzzle: new THREE.Object3D(),
    eject: new THREE.Object3D(),
    flash: flashGroup(mt, def.flash || 1),
    lhand: new THREE.Group(),
    lhandBase: new THREE.Vector3(),
    rhand: new THREE.Group(),
    scopeParts: [],
    optic: gm.optic,
    hipPos,
    adsPos,
  };
  if (gm.mag) {
    view.mag = gm.mag;
    view.magBase = gm.mag.position.clone();
  }
  if (gm.mover && def.moverKind) {
    view.mover = gm.mover;
    view.moverBase = gm.mover.position.clone();
    view.moverKind = def.moverKind;
  }

  const gr = P(...def.gripR);
  view.rhand = rightHand(mt, def.handRotX);
  view.rhand.position.copy(gr);
  group.add(view.rhand);

  const gl = P(...def.gripL);
  const lh = leftHand(mt);
  if (def.kind === "pistol") {
    lh.rotation.set(0, 0.3, 0.5);
    gl.set(gr.x - 0.03, gr.y - 0.05, gr.z + 0.01);
  }
  lh.position.copy(gl);
  lh.visible = def.kind !== "melee";
  view.lhand = lh;
  view.lhandBase = gl.clone();
  group.add(lh);

  view.muzzle.position.copy(P(...def.muzzle));
  view.eject.position.copy(P(...def.eject));
  group.add(view.muzzle, view.eject);
  view.muzzle.add(view.flash);
  return view;
}

export function buildGrenadeView(mt: HandMats): THREE.Group {
  const g = new THREE.Group();
  const m = cloneModel("grenade");
  prepGun(m);
  m.scale.setScalar(1.1);
  g.add(m);
  const hand = leftHand(mt);
  hand.position.set(0.0, -0.045, 0.0);
  hand.rotation.set(0.3, 0, 0);
  g.add(hand);
  return g;
}
