// The person assembled: which painting goes where, in which order, for a pose. No Pixi and no canvas calls, so the stage, the posters and the tests share it.
//
// ROUND THE NECK, from behind to in front. Whatever goes round a neck is in two places at once, so it is painted in two or three pieces:
//   neckB    far half of collars, knot of a kerchief          behind the neck
//   trunk    shirt, tie, vest, straps, kerchief, COAT, pin, scarf   in the order dress.ts paints them
//   chest    long beard, hanging end of a mask                over the coat, under the chin: hung from the head, falling straight
//   head     face, beard, hair, glasses, mask
//   collar   near half of a standing collar, of a scarf       only in front of the corner of the jaw
//   front    a lock or a plait over the shoulder              over every collar
// A garment that needs to lie over another on one side and under it on the other gets a piece on both sides, never an exception here.
import { angleTo, approach, clamp, lerp, Spring, type Vec } from '../core/math';
import { HOLSTER } from '../rig/animator';
import { limbAngle, type HandShape, type Joint, type Pose, type Solved } from '../rig/skeleton';
import type { Hanging, RegionId } from './costume';
import { boxOf, FACE_SHAPES, HANDS } from './costume';
import type { Body } from './body';
import { along, Chain, drape, fan, grid, limb, mane, rigid, trunk, type Grid } from './bend';
import { LOOKS } from './faces';

export interface Part {
  id: RegionId;
  grid: Grid;
  pos: Float32Array;
  on: boolean;
  /** Per vertex 0-1: where the rim of light may fall. Not where two regions run into each other. */
  rim: Float32Array;
  /** The far limbs stand a little in the shade. */
  dim: number;
}
type Place = (s: Solved, pose: Pose) => void;

export class Figure {
  /** Back to front. */
  readonly parts: Part[] = [];
  hatOn: boolean;
  private readonly places: Place[] = [];
  private readonly chains: { chain: Chain; bone: 'pelvis' | 'head' | 'neck' | 'chest'; jaw: boolean }[] = [];
  private readonly short = { N: 0, F: 0 };
  /** Cloth over the shoulders: how the hanging edge swings and how the lifted one follows the arm. */
  private readonly capes: { side: 'N' | 'F'; hang: Spring; lift: Spring }[] = [];
  private last: Solved | null = null;
  private now: Solved | null = null;
  private dt = 0;

  constructor(readonly body: Body, hang: Hanging, has: (id: RegionId) => boolean) {
    this.hatOn = has('hat');
    const { spec } = body;
    const fade = (y0: number, y1: number) => (_x: number, y: number): number => Math.max(0, Math.min(1, (y - y0) / (y1 - y0)));
    const add = (id: RegionId, g: Grid, place: (out: Float32Array, s: Solved, pose: Pose, part: Part) => void, o: { rim?: (x: number, y: number) => number; dim?: number } = {}): void => {
      if (!has(id)) return;
      const n = g.cols * g.rows;
      const rim = new Float32Array(n).fill(1);
      if (o.rim) for (let i = 0; i < n; i++) rim[i] = o.rim(g.rest[i * 2]!, g.rest[i * 2 + 1]!);
      const part: Part = { id, grid: g, pos: new Float32Array(n * 2), on: true, rim, dim: o.dim ?? 1 };
      this.parts.push(part);
      this.places.push((s, pose) => { if (part.on) place(part.pos, s, pose, part); });
    };
    const quad = (id: RegionId): Grid => grid(boxOf(id), 2, 2);

    const skirt = (id: 'skirtB' | 'skirtN' | 'skirtF', xl: number, xr: number, stiff: number): void => {
      if (!has(id)) return;
      const len = hang.coat + 4;
      const edge = (x: number, leg: 'N' | 'F' | null, side: -1 | 1): Chain => {
        const c = new Chain(x, -6, len, 6, { stiff, limit: 0.5, phase: x * 0.13 });
        // The leg on that side holds the cloth off.
        if (leg) c.push = (p, share) => this.hold(p, leg, side, share);
        this.chains.push({ chain: c, bone: 'pelvis', jaw: false });
        return c;
      };
      const left = edge(xl, id === 'skirtF' ? null : 'N', -1);
      const right = edge(xr, id === 'skirtN' ? null : 'F', 1);
      add(id, grid(boxOf(id), 5, 15), (out, s) => drape(out, this.at(id), s.pelvis, left, right), { rim: fade(0, 16), dim: id === 'skirtB' ? 0.9 : 1 });
    };
    const tail = (layer: 'behind' | 'chest' | 'front'): void => {
      for (const t of hang.tails) if (t.layer === layer && has(t.region)) {
        const chain = new Chain(t.at.x, t.at.y, t.length, 6, { stiff: t.stiff, limit: t.region === 'beard' || t.region === 'drop' ? 0.75 : 0.9, phase: t.at.x, lean: t.rest, weight: 0.55 });
        this.chains.push({ chain, bone: t.bone, jaw: t.jaw ?? false });
        add(t.region, grid(boxOf(t.region), 3, 13), (out) => along(out, this.at(t.region), shift(chain, t.at.y)));
      }
    };
    const cape = (side: 'N' | 'F', dim: number): void => {
      const id = `drape${side}` as const;
      if (!has(id)) return;
      const c = { side, hang: new Spring(0, 0, 90, 15), lift: new Spring(0, 0, 150, 19) };
      this.capes.push(c);
      add(id, grid(boxOf(id), 9, 13), (out, s) => { const j = s[`arm${side}1`]; fan(out, this.at(id), j.x, j.y, c.hang.x, c.lift.x, 13 * spec.limb); }, { rim: fade(8, 20), dim });
    };
    const hands = (side: 'N' | 'F', when: (shape: HandShape) => boolean, dim: number): void => {
      for (const shape of HANDS) if (when(shape)) add(`hand${side}.${shape}`, quad(`hand${side}.${shape}`), (out, s) => { const j = s[`hand${side}`]; rigid(out, this.at(`hand${side}.${shape}`), j.x, j.y, j.r); }, { rim: fade(-9, 0), dim });
    };
    const gun = (where: 'handN' | 'handF' | 'holster'): void => add('gun', quad('gun'), (out, s, pose, part) => {
      part.on = pose.gun === where;
      if (where === 'holster') { const h = this.holster(s); rigid(out, part.grid, h.x, h.y, h.r + Math.PI / 2 + 0.06); return; }
      const j = s[where];
      rigid(out, part.grid, j.x, j.y, j.r + Math.PI / 2 + pose.gunSpin);
    });
    const arm = (side: 'N' | 'F', dim: number): void => add(`arm${side}`, grid(boxOf('armN'), 5, 27), (out, s) => limb(out, this.at(`arm${side}`), s[`arm${side}1`], s[`arm${side}2`], spec.upperArm, spec.foreArm, this.short[side]), { rim: (x, y) => (x > 0 ? fade(8, 18)(x, y) : fade(4, 14)(x, y)), dim });
    const leg = (side: 'N' | 'F', dim: number): void => {
      const foot = (): void => add(`foot${side}`, grid(boxOf(`foot${side}`), side === 'N' ? 9 : 2, 2), (out, s, pose) => {
        const j = s[`foot${side}`];
        if (side === 'N') boot(out, this.at('footN'), j, pose.splay ?? 0); else rigid(out, this.at('footF'), j.x, j.y, j.r);
      }, { rim: fade(-6, 0), dim });
      if (!hang.tucked) foot();
      add(`leg${side}`, grid(boxOf('legN'), 5, 29), (out, s) => limb(out, this.at(`leg${side}`), s[`leg${side}1`], s[`leg${side}2`], spec.thigh, spec.shin), { rim: fade(12, 22), dim });
      if (hang.tucked) foot();
    };
    const round = (id: 'neckB' | 'collar', rows: number, dim = 1): void => add(id, grid(boxOf(id), 5, rows), (out, s) => trunk(out, this.at(id), s, spec), { dim, rim: (_x, y) => (id === 'collar' && y > -80 ? 0 : 1) });

    skirt('skirtB', -22, 22, 0.5);
    tail('behind');
    if (hang.mane) {
      const chain = new Chain(-6, hang.mane, 34, 5, { stiff: 0.5, limit: 0.6, phase: 1, weight: 0.5 });
      this.chains.push({ chain, bone: 'head', jaw: false });
      add('hairBack', grid(boxOf('hairBack'), 4, 15), (out, s) => mane(out, this.at('hairBack'), s.head, chain, hang.mane), { rim: () => 0.4 });
    } else add('hairBack', quad('hairBack'), (out, s) => { const { head: h } = s; rigid(out, this.at('hairBack'), h.x, h.y, h.r); }, { rim: () => 0.4 });
    round('neckB', 11, 0.9);
    gun('handF');
    hands('F', () => true, 0.93);
    arm('F', 0.93);
    cape('F', 0.93);
    leg('F', 0.93);
    skirt('skirtF', 10, 26, 0.6);
    leg('N', 1);
    add('trunk', grid(boxOf('trunk'), 5, 23), (out, s) => trunk(out, this.at('trunk'), s, spec), { rim: (x, y) => (y > 4 ? 0 : y < -78 ? 0 : x > 6 ? 1 : 0.3) });
    skirt('skirtN', -28, -2, 0.6);
    tail('chest');
    // Holding his stomach: this part of the far arm comes round in front.
    const half = grid(boxOf('armF'), 5, 13, 36, boxOf('armF').y + boxOf('armF').h);
    hands('F', (h) => h === 'clutch', 0.97);
    add('armF', half, (out, s) => limb(out, half, s.armF1, s.armF2, spec.upperArm, spec.foreArm), { dim: 0.97 });
    for (const f of FACE_SHAPES) add(`head.${f}`, quad(`head.${f}`), (out, s) => rigid(out, this.at(`head.${f}`), s.head.x, s.head.y, s.head.r), { rim: (x, y) => (x > 0 && y < 8 ? 1 : 0) });
    add('shade', quad('shade'), (out, s) => rigid(out, this.at('shade'), s.head.x, s.head.y, s.head.r), { rim: () => 0 });
    round('collar', 13);
    tail('front');
    add('hat', quad('hat'), (out, s) => rigid(out, this.at('hat'), s.head.x, s.head.y, s.head.r));
    add('holsterB', quad('holsterB'), (out, s) => { const h = this.holster(s); rigid(out, this.at('holsterB'), h.x, h.y, h.r); }, { rim: () => 0.5 });
    gun('holster');
    add('holster', quad('holster'), (out, s) => { const h = this.holster(s); rigid(out, this.at('holster'), h.x, h.y, h.r); });
    gun('handN');
    hands('N', () => true, 1);
    arm('N', 1);
    cape('N', 1);
  }

  private readonly grids = new Map<RegionId, Grid>();
  private at(id: RegionId): Grid { let g = this.grids.get(id); if (!g) { g = this.parts.find((p) => p.id === id)!.grid; this.grids.set(id, g); } return g; }
  private holster(s: Solved): { x: number; y: number; r: number } {
    const { pelvis: p, legN1: l } = s;
    const c = Math.cos(p.r); const q = Math.sin(p.r);
    // Tied to the thigh, hung from the belt: it follows both.
    return { x: p.x + HOLSTER.x * c - HOLSTER.y * q, y: p.y + HOLSTER.x * q + HOLSTER.y * c, r: p.r + Math.max(-0.5, Math.min(0.5, (l.r - p.r) * 0.4)) + 0.05 };
  }
  /** Keeps the edge of a skirt outside the leg it hangs beside. */
  private hold(p: Vec, leg: 'N' | 'F', side: -1 | 1, share: number): void {
    const s = this.now;
    if (!s) return;
    const bones = [s[`leg${leg}1`], s[`leg${leg}2`], s[`foot${leg}`]] as const;
    for (let i = 0; i < 2; i++) {
      const a = bones[i]!; const b = bones[i + 1]!;
      const [hi, lo] = a.y < b.y ? [a, b] : [b, a];
      if (p.y < hi.y || p.y > lo.y) continue;
      const x = lerp(hi.x, lo.x, (p.y - hi.y) / (lo.y - hi.y || 1)) + side * 7 * Math.min(1, share * 2.5);
      if ((p.x - x) * side < 0) p.x = lerp(p.x, x, 0.6);
    }
  }
  private swing(s: Solved, dt: number, wind: number): void {
    for (const c of this.capes) {
      const a = s[`arm${c.side}1`]; const b = s[`arm${c.side}2`]; const h = s[`hand${c.side}`];
      // The cloth reaches a little past the elbow, so it follows the whole arm and not only its upper half.
      const to = { x: lerp(b.x, h.x, 0.32), y: lerp(b.y, h.y, 0.32) };
      const lean = s.chest.r;
      const hangTo = clamp(angleTo(0, -lean * 0.15) * -1 - wind * 0.05, lean - 0.8, lean + 0.8);
      const liftTo = hangTo + angleTo(hangTo, limbAngle(to.x - a.x, to.y - a.y));
      if (!this.last || dt <= 0) { if (!this.last) { c.hang.snap(hangTo); c.lift.snap(liftTo); } continue; }
      // Thrown by the shoulder that carries it.
      const was = this.last[`arm${c.side}1`];
      c.hang.kick(clamp((a.x - was.x) * 0.9, -3, 3));
      c.hang.target = hangTo + Math.sin(this.time * 1.3 + (c.side === 'N' ? 0 : 1)) * wind * 0.03;
      c.lift.target = liftTo;
      c.hang.step(dt); c.lift.step(dt);
    }
  }
  private time = 0;

  /** Puts every part where the bones say. `dt` moves the cloth. */
  apply(s: Solved, pose: Pose, dt: number, wind: number): void {
    this.dt = dt; this.time += dt; this.now = s;
    for (const side of ['N', 'F'] as const) this.short[side] = approach(this.short[side], pose.gun === `hand${side}` && pose[`hand${side}`] === 'grip' ? 7 : 0, 26, dt || 1);
    const jaw = LOOKS[pose.face].jaw;
    for (const c of this.chains) c.chain.step(s[c.bone], this.dt, wind, c.jaw ? jaw : 0);
    this.swing(s, dt, wind);
    this.last = s === this.last ? s : copy(s);
    const clutch = pose.handF === 'clutch';
    let seenClutch = 0; let seenArm = 0;
    for (const p of this.parts) {
      const [kind, shape] = p.id.split('.') as [string, string | undefined];
      if (kind === 'handN') p.on = pose.handN === shape;
      else if (kind === 'handF') { p.on = pose.handF === shape; if (shape === 'clutch') p.on = clutch && ++seenClutch === 2; }
      else if (kind === 'head') p.on = pose.face === shape;
      else if (p.id === 'hat' || p.id === 'shade') p.on = this.hatOn;
      else if (p.id === 'gun') p.on = true;
      else if (p.id === 'armF') p.on = ++seenArm === 1 || clutch;
    }
    for (const place of this.places) place(s, pose);
  }
  /** Lets the cloth come to rest, for a portrait. */
  settle(s: Solved, pose: Pose, wind = 0): void { this.now = s; for (let i = 0; i < 40; i++) for (const c of this.chains) c.chain.step(s[c.bone], 0.03, wind, c.jaw ? LOOKS[pose.face].jaw : 0); this.apply(s, pose, 0, wind); }
}
/** Only what the capes look back at. The animator reuses its objects, so this has to be a copy. */
const copy = (s: Solved): Solved => ({ ...s, armN1: { ...s.armN1 }, armF1: { ...s.armF1 } });
/** Tails are painted from their own root; the chain measures from where it is tied on. */
const shift = (chain: Chain, by: number): Chain => ({ at: (y: number) => chain.at(y + by) }) as Chain;

/**
 * The near boot. `splay` turns it from side view (0) to pointing the other way (1). It gets narrow on the way round, as a foot seen from
 * the front does, but never thinner than an ankle, and the toe comes a little towards us.
 */
function boot(out: Float32Array, g: Grid, j: Joint, splay: number): void {
  const k = lerp(1, -0.85, clamp(splay));
  const c = Math.cos(j.r); const s = Math.sin(j.r);
  const turning = Math.sqrt(Math.max(0, 1 - k * k));
  for (let v = 0; v < out.length; v += 2) {
    const px = g.rest[v]!; const py = g.rest[v + 1]!;
    // Within the ankle it keeps its width; only heel and toe swing round.
    const core = clamp(px, -6.5, 6.5);
    const x = core * (k < 0 ? lerp(1, -1, clamp(-k / 0.25)) : 1) * (Math.abs(k) < 0.25 ? lerp(0.62, 1, Math.abs(k) / 0.25) : 1) + (px - core) * k;
    const y = py + turning * clamp((px - 6.5) / 22) * 1.6;
    out[v] = j.x + x * c - y * s; out[v + 1] = j.y + x * s + y * c;
  }
}
