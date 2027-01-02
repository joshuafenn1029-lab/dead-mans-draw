/** Every move worth judging, as scripts. The film page, the report and the tests all play these, so what is measured is what is seen. */
import { Animator, idleIntent, type Gesture, type Intent, type Style } from '../src/rig/animator';
import { bodySpec, BONES, type BoneId, type Solved } from '../src/rig/skeleton';
import type { DownManner, FakeKind, Zone } from '../src/types/duel';

export const H = 1 / 120;
const AIM = { x: 460, y: -155 };
export interface Move {
  seconds: number;
  before?: Partial<Intent>;
  seed?: number;
  style?: Style;
  /** Called every step; `at(t)` is true in the one step that holds that moment. */
  go(a: Animator, i: Intent, t: number, at: (t: number) => boolean): void;
  /** Moments a bullet or a blow makes a sudden change natural. */
  blows?: number[];
}
const set = (i: Intent, o: Partial<Intent>): void => { Object.assign(i, o); };
const ready: Partial<Intent> = { stance: 'hover', aimAt: AIM };
const aiming: Partial<Intent> = { stance: 'aim', aimAt: AIM };

/** One whole exchange: hover, draw, aim, shot, holster. */
export const exchange = (over: Partial<Intent> = {}, draw = 0.36, power = 1, hold = 0.55): Move => ({
  seconds: 0.25 + draw + hold + 2.9, before: { ...ready, ...over }, blows: [0.25 + draw + hold],
  go(a, i, t, at) {
    const d0 = 0.25, d1 = d0 + draw, s = d1 + hold;
    if (t < d0) return;
    if (t < d1) set(i, { stance: 'draw', drawT: (t - d0) / draw });
    else if (t < s) set(i, { stance: 'aim', drawT: 1 });
    if (at(s)) { a.recoil(power); set(i, { stance: 'fired' }); }
    if (at(s + 1.1)) set(i, { stance: 'holster' });
    if (at(s + 2.4)) set(i, { stance: 'idle' });
  },
});
interface Blow { part?: string; x?: number; y?: number; dx?: number; dy?: number }
export const wound = (zone: Zone, after: Partial<Intent>, before: Partial<Intent> = aiming, power = 1, where?: Blow): Move => ({
  seconds: 2.2, before, blows: [0.1],
  go(a, i, _t, at) { if (at(0.1)) { (a.flinch as (z: Zone, p: number, w?: Blow) => void).call(a, zone, power, where); set(i, after); } },
});
export const death = (zone: Zone, seed: number, before: Partial<Intent> = aiming, manner: DownManner = 'killed', power = 1, where?: Blow): Move => ({
  seconds: 2.6, before, seed, blows: [0.1],
  go(a, i, _t, at) { if (at(0.1)) { (a.flinch as (z: Zone, p: number, w?: Blow) => void).call(a, zone, power, where); set(i, { stance: 'down', down: { manner, zone } }); } },
});
const gesture = (g: Gesture): Move => ({ seconds: 2.9, go(a, _i, _t, at) { if (at(0.15)) a.gesture(g); } });
const fake = (k: FakeKind): Move => ({ seconds: 1.2, before: ready, go(a, _i, _t, at) { if (at(0.1)) a.fake(k); } });

export const MOVES: Record<string, Move> = {
  idle: { seconds: 6, go() {} },
  hover: { seconds: 3, go(_a, i, _t, at) { if (at(0.5)) i.stance = 'hover'; } },
  draw: exchange(), 'draw-fast': exchange({}, 0.17), 'draw-slow': exchange({}, 0.7, 1.5), 'draw-left': exchange({ hand: 'F', hurtN: true }), 'draw-knee': exchange({ kneeling: true }), 'draw-gut': exchange({ doubled: true }),
  'hit-stomach': wound('stomach', { doubled: true, stance: 'lost' }), 'hit-leg': wound('leg', { kneeling: true }), 'hit-gunarm': wound('gunArm', { hurtN: true, stance: 'lost' }), 'hit-offarm': wound('offArm', { hurtF: true }), 'hit-gun': wound('gun', { stance: 'lost' }), 'hit-hat': wound('hat', {}), 'hit-plate': wound('chest', {}, aiming, 0.7), 'hit-miss': wound('miss', {}, ready, 0.6),
  'hit-leg-hover': wound('leg', { kneeling: true }, ready), 'hit-gut-knee': wound('stomach', { doubled: true }, { ...aiming, kneeling: true }),
  'die-chest': death('chest', 0), 'die-chest-2': death('chest', 1), 'die-chest-3': death('chest', 2), 'die-chest-4': death('chest', 3), 'die-chest-5': death('chest', 5), 'die-head': death('head', 0), 'die-head-2': death('head', 1), 'die-head-3': death('head', 2),
  'die-gut': death('stomach', 0, { ...aiming, doubled: true }, 'bled-out'), 'die-gut-2': death('stomach', 1, { ...aiming, doubled: true }, 'bled-out'), 'die-knee': death('chest', 1, { ...aiming, kneeling: true }), 'yield-arm': death('gunArm', 1, aiming, 'yielded'), 'yield-gut': death('stomach', 3, { ...aiming, doubled: true }, 'yielded'),
  rise: { seconds: 3.4, seed: 0, before: { stance: 'down', down: { manner: 'killed', zone: 'chest' } }, go(a, i, _t, at) { if (at(0.1)) { a.revive(); set(i, { down: null, stance: 'idle' }); } } },
  ...Object.fromEntries((['tip-hat', 'spin-gun', 'crack-neck', 'spit', 'beckon', 'bow', 'roll-coin', 'pray', 'drink', 'flex-fingers'] as Gesture[]).map((g) => [`g-${g}`, gesture(g)])),
  ...Object.fromEntries((['twitch', 'reach', 'shout', 'step', 'signal'] as FakeKind[]).map((k) => [`f-${k}`, fake(k)])),
};

const copy = (s: Solved): Solved => Object.fromEntries(BONES.map((b) => [b, { ...s[b] }])) as Solved;
export interface Take { frames: Solved[]; contacts: number[]; animator: Animator }
/** Plays a move and keeps every step. `each` sees the animator as it goes, for drawing. */
export function play(m: Move, each?: (a: Animator, n: number, t: number) => void): Take {
  const a = new Animator(bodySpec('male', 'average'), m.seed ?? 3, m.style ?? 'upright');
  const i: Intent = { ...idleIntent(), ...m.before };
  for (let n = 0; n < 240; n++) a.update(H, i);
  const t0 = a.contacts.length;
  const frames: Solved[] = [copy(a.solved)];
  const contacts: number[] = [];
  let heard = t0;
  for (let n = 0; n < m.seconds / H; n++) {
    const t = n * H;
    m.go(a, i, t, (x) => x >= t - 1e-9 && x < t + H - 1e-9);
    a.update(H, i);
    if (a.contacts.length !== heard) { if (a.contacts.length > 0) contacts.push(t); heard = a.contacts.length; }
    frames.push(copy(a.solved));
    each?.(a, n, t);
  }
  return { frames, contacts, animator: a };
}

export const WATCHED = ['pelvis', 'chest', 'head', 'armN2', 'handN', 'handF', 'footN', 'footF'] as const satisfies readonly BoneId[];
/** Units per second, one value per step. */
export const speeds = (f: Solved[], b: BoneId): number[] => f.slice(1).map((s, n) => Math.hypot(s[b].x - f[n]![b].x, s[b].y - f[n]![b].y) / H);
/** How much the velocity changes in one step: a pop is a high single value. */
export const jolts = (f: Solved[], b: BoneId): number[] => f.slice(2).map((s, n) => Math.hypot(s[b].x - 2 * f[n + 1]![b].x + f[n]![b].x, s[b].y - 2 * f[n + 1]![b].y + f[n]![b].y) / H);
