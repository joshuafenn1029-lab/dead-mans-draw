/**
 * Looks for clothes that go through each other. Every layer of every outfit is painted alone, laid on the bones pixel by pixel, and checked:
 * is anything over something it belongs under, does skin show where cloth should be, are there holes in the figure?
 *   ?rows=200 outfits (a covering set: every pair of things round the neck meets at least once), &bodies=male.average,female.heavy,
 *   &src=../some/other/src checks another copy of the game, &show=50 paints the worst frames, &poses=idle,aim
 */
import type { Costume } from '../src/character/costume';
import type { Figure } from '../src/character/figure';
import { ITEMS } from '../src/content/items';
import { Rng } from '../src/core/rng';
import { Animator, idleIntent, type Intent } from '../src/rig/animator';
import { bodySpec, type Pose, type Solved } from '../src/rig/skeleton';
import type { Appearance, CosmeticItem, Slot } from '../src/types/appearance';

const q = new URLSearchParams(location.search);
const src = q.get('src') ?? '../src';
const load = async (file: string): Promise<Record<string, never>> => import(/* @vite-ignore */ `${src}/character/${file}.ts`);
const { Costume: CostumeClass } = (await load('costume')) as unknown as { Costume: new (who: Appearance, scale: number) => Costume };
const { jobs } = (await load('dress')) as unknown as { jobs: (c: Costume, look: null, faces: string[]) => ((() => void) & { slot: string })[] };
const { Figure: FigureClass } = (await load('figure')) as unknown as { Figure: new (...a: unknown[]) => Figure };

const S = 1.5;
const [X0, Y0, W, H] = [-95, -252, 300, 384];
const HIGH = new Set(['fur', 'jackal', 'bounty', 'undertaker', 'reckoning']);
/** What lies over what, from the skin outwards. Ties go into the vest, a kerchief under the coat, a scarf round its collar unless that stands up. */
function depth(slot: string, item: CosmeticItem | undefined, coat: string): number {
  switch (slot) {
    case 'skin': return 0; case 'shirt': return 1; case 'pants': return 1.2; case 'vest': return 2; case 'belt': return 3.4; case 'buckle': return 3.5;
    case 'strap': return item?.shape === 'suspenders' ? 1.5 : 3;
    case 'neck': return ['cross', 'bones', 'noose'].includes(item?.shape ?? '') ? 4 : 1.7;
    case 'coat': return 6; case 'chest': return 6.5; case 'face': return 8; case 'eyewear': return 9.2; case 'facialHair': return 9; case 'mouth': return 9.6; case 'hair': return 10; case 'hat': return 12;
    case 'bandana': return item?.shape === 'kerchief' ? 5 : item?.shape === 'scarf' ? (HIGH.has(coat) ? 5 : 7) : 9.5;
    default: return -1;
  }
}
interface Layer { slot: string; depth: number; w: number; mask: Uint8Array }
type Layers = Map<string, Layer[]>;

function paintApart(c: Costume): { layers: Layers; has: Set<string> } {
  const layers: Layers = new Map();
  const has = new Set<string>();
  const coat = c.wears('coat')?.shape ?? '';
  const box = c as unknown as { sheets: Map<string, { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D }> };
  let hair: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | undefined;
  for (const job of jobs(c, null, ['calm', 'pain', 'dead'])) {
    box.sheets = new Map(hair ? [['hairFront', hair]] : []);
    if (job.slot !== 'shade') job();
    for (const [id, s] of box.sheets) {
      if (id === 'hairFront') { hair = s; continue; }
      const { width: w, height: h } = s.canvas;
      has.add(id);
      const d = s.ctx.getImageData(0, 0, w, h).data;
      const mask = new Uint8Array(w * h);
      for (let i = 0; i < mask.length; i++) mask[i] = d[i * 4 + 3]! > 205 ? 1 : 0;
      const list = layers.get(id) ?? []; layers.set(id, list);
      list.push({ slot: job.slot, depth: depth(job.slot, c.wears(job.slot as Slot), coat), w, mask });
      s.canvas.width = 0;
    }
  }
  box.sheets = new Map();
  return { layers, has };
}

const aim = { x: 420, y: -165 };
const POSES: Record<string, { over: Partial<Intent>; at: number }> = {
  idle: { over: {}, at: 1.2 }, hover: { over: { stance: 'hover', nerve: 1 }, at: 1.2 }, aim: { over: { stance: 'aim', aimAt: aim }, at: 1.2 }, 'aim F': { over: { stance: 'aim', aimAt: aim, hand: 'F', hurtN: true }, at: 1.2 },
  kneel: { over: { stance: 'aim', aimAt: aim, kneeling: true }, at: 1.4 }, doubled: { over: { stance: 'hover', doubled: true }, at: 1.4 },
  'head back': { over: { stance: 'down', down: { manner: 'killed', zone: 'head' } }, at: 0.22 }, falling: { over: { stance: 'down', down: { manner: 'killed', zone: 'chest' } }, at: 0.45 }, lying: { over: { stance: 'down', down: { manner: 'killed', zone: 'stomach' } }, at: 2.4 },
};
const poses = (q.get('poses')?.split(',') ?? Object.keys(POSES)).filter((p) => POSES[p]);
/** The same skeleton poses for every outfit on one body, at 60 steps a second so the cloth can follow. */
function film(body: Appearance['body'], build: Appearance['build']): Record<string, { s: Solved; pose: Pose }[]> {
  return Object.fromEntries(poses.map((name) => {
    const { over, at } = POSES[name]!;
    const a = new Animator(bodySpec(body, build), 3);
    for (let i = 0; i < 40; i++) a.update(1 / 60, idleIntent());
    const frames: { s: Solved; pose: Pose }[] = [];
    for (let i = 0; i < at * 60; i++) { a.update(1 / 60, { ...idleIntent(), ...over }); frames.push({ s: structuredClone(a.solved), pose: structuredClone(a.pose) }); }
    return [name, frames.slice(-36)];
  }));
}

const top = new Int16Array(W * H);
const most = new Float32Array(W * H);
const who = new Int16Array(W * H);
const bad = new Int32Array(W * H);
const skin = new Uint8Array(W * H);
interface Found { order: number; skin: number; holes: number; pairs: Map<string, number> }
function inspect(f: Figure, c: Costume, layers: Layers, s: Solved): Found {
  top.fill(-1); most.fill(-1); who.fill(-1); bad.fill(0); skin.fill(0);
  const names: string[] = [];
  const idOf = (n: string): number => { let i = names.indexOf(n); if (i < 0) { names.push(n); i = names.length - 1; } return i; };
  const trunkAt = f.parts.findIndex((p) => p.id === 'trunk');
  const [hc, hs] = [Math.cos(s.head.r), Math.sin(s.head.r)];
  const mid = c.body.trunk.middle(-70)[0];
  f.parts.forEach((p, order) => {
    if (!p.on || /^(gun|shade|holster)/.test(p.id)) return;
    const list = layers.get(p.id); if (!list?.length) return;
    // Arms and hands pass in front of everything; only what sits on the body has an order among itself.
    const stacked = order >= trunkAt && !/^(arm|hand|leg|foot|skirt|sash)/.test(p.id);
    const { index, uv, rest } = p.grid; const { pos } = p;
    const ids = list.map((l) => idOf(l.slot));
    const w = list[0]!.w; const h = list[0]!.mask.length / w;
    const wing = p.id === 'collar';
    const isTrunk = p.id === 'trunk'; const isArm = p.id.startsWith('arm');
    for (let t = 0; t < index.length; t += 3) {
      const [a, b, d] = [index[t]! * 2, index[t + 1]! * 2, index[t + 2]! * 2];
      const [ax, ay, bx, by, dx, dy] = [(pos[a]! - X0) * S, (pos[a + 1]! - Y0) * S, (pos[b]! - X0) * S, (pos[b + 1]! - Y0) * S, (pos[d]! - X0) * S, (pos[d + 1]! - Y0) * S];
      const det = (bx - ax) * (dy - ay) - (dx - ax) * (by - ay);
      if (Math.abs(det) < 1e-6) continue;
      const [x0, x1, y0, y1] = [Math.max(0, Math.floor(Math.min(ax, bx, dx))), Math.min(W - 1, Math.ceil(Math.max(ax, bx, dx))), Math.max(0, Math.floor(Math.min(ay, by, dy))), Math.min(H - 1, Math.ceil(Math.max(ay, by, dy)))];
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const u = ((x - ax) * (dy - ay) - (dx - ax) * (y - ay)) / det; const v = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / det;
        if (u < 0 || v < 0 || u + v > 1) continue;
        const k = 1 - u - v;
        const tx = Math.min(w - 1, (uv[a]! * k + uv[b]! * u + uv[d]! * v) * w | 0); const ty = Math.min(h - 1, (uv[a + 1]! * k + uv[b + 1]! * u + uv[d + 1]! * v) * h | 0);
        const at = ty * w + tx; const i = y * W + x;
        for (let n = 0; n < list.length; n++) {
          const l = list[n]!;
          if (!l.mask[at]) continue;
          top[i] = ids[n]!; skin[i] = 0;
          if (l.slot === 'skin') { const ry = rest[a + 1]! * k + rest[b + 1]! * u + rest[d + 1]! * v; const rx = rest[a]! * k + rest[b]! * u + rest[d]! * v; if ((isTrunk && ry > -79 && (Math.abs(rx - mid) > 8.6 || ry > -54)) || (isArm && ry < 40)) skin[i] = 1; }
          if (!stacked) { bad[i] = 0; continue; }
          let z = l.depth;
          // A collar or a scarf stands in front of the corner of the jaw, not in front of the chin.
          if (wing) { const px = x / S + X0 - s.head.x; const py = y / S + Y0 - s.head.y; if (px * hc + py * hs < 5.5) z = Math.max(z, 9.8); }
          if (z < most[i]! - 0.01) bad[i] = (ids[n]! + 1) * 64 + who[i]! + 1; else { bad[i] = 0; most[i] = z; who[i] = ids[n]!; }
        }
      }
    }
  });
  const pairs = new Map<string, number>(); let wrong = 0; let bare = 0;
  for (let i = 0; i < bad.length; i++) { if (bad[i]) { wrong++; const key = `${names[(bad[i]! >> 6) - 1]} over ${names[(bad[i]! & 63) - 1]}`; pairs.set(key, (pairs.get(key) ?? 0) + 1); } if (skin[i]) bare++; }
  return { order: wrong / S / S, skin: bare / S / S, holes: holes() / S / S, pairs };
}
/** Small empty places with cloth all round them. A gap between arm and body is large and allowed. */
const seen = new Uint8Array(W * H);
function holes(): number {
  seen.fill(0); let sum = 0;
  for (let i = 0; i < seen.length; i++) {
    if (seen[i] || top[i]! >= 0) continue;
    const stack = [i]; seen[i] = 1; let n = 0; let open = false;
    while (stack.length) { const j = stack.pop()!; n++; const x = j % W; if (x === 0 || x === W - 1 || j < W || j >= W * (H - 1)) { open = true; continue; } for (const m of [j - 1, j + 1, j - W, j + W]) if (!seen[m] && top[m]! < 0) { seen[m] = 1; stack.push(m); } }
    if (!open && n > 1 && n < 14 * S * S) sum += n;
  }
  return sum;
}

/* ---------------------------------------------------------- the outfits */
const ZONE: Slot[] = ['shirt', 'neck', 'bandana', 'vest', 'strap', 'coat', 'facialHair', 'hair'];
const variantMatters = new Set(['beard', 'bandolier', 'scarf']);
const choices = (slot: Slot, body: Appearance['body']): (CosmeticItem | null)[] => {
  const known = new Set<string>(); const out: (CosmeticItem | null)[] = slot === 'shirt' || slot === 'hair' ? [] : [null];
  for (const i of ITEMS) { if (i.slot !== slot || (i.fits && !i.fits.includes(body))) continue; const key = variantMatters.has(i.shape) ? i.id : i.shape; if (!known.has(key)) { known.add(key); out.push(i); } }
  return out;
};
/** Rows in which every pair of choices from two different slots occurs at least once. */
function covering(body: Appearance['body'], limit: number): (CosmeticItem | null)[][] {
  const rng = new Rng(11); const sets = ZONE.map((s) => choices(s, body)); const done = new Set<string>(); const rows: (CosmeticItem | null)[][] = [];
  const key = (i: number, a: CosmeticItem | null, j: number, b: CosmeticItem | null): string => `${i}${a?.id}|${j}${b?.id}`;
  const total = sets.reduce((t, a, i) => t + sets.slice(i + 1).reduce((n, b) => n + a.length * b.length, 0), 0);
  while (done.size < total && rows.length < limit) {
    let best: (CosmeticItem | null)[] = []; let gain = -1;
    for (let attempt = 0; attempt < 14; attempt++) {
      const row: (CosmeticItem | null)[] = Array(ZONE.length).fill(null); const set: number[] = []; let g = 0;
      for (const i of rng.shuffle(ZONE.map((_, k) => k))) {
        let pick = sets[i]![0]!; let most_ = -1;
        for (const cand of rng.shuffle(sets[i]!)) { let n = 0; for (const j of set) if (!done.has(i < j ? key(i, cand, j, row[j]!) : key(j, row[j]!, i, cand))) n++; if (n > most_) { most_ = n; pick = cand as CosmeticItem; } }
        row[i] = pick; set.push(i); g += Math.max(0, most_);
      }
      if (g > gain) { gain = g; best = row; }
    }
    best.forEach((a, i) => best.forEach((b, j) => { if (i < j) done.add(key(i, a, j, b)); }));
    rows.push(best);
  }
  return rows;
}

const bodies = (q.get('bodies') ?? 'male.average,male.lean,male.heavy,female.average,female.lean,female.heavy').split(',').map((b) => b.split('.') as [Appearance['body'], Appearance['build']]);
const started = performance.now();
const totals = { frames: 0, outfits: 0, order: 0, skin: 0, holes: 0, badFrames: 0 };
const perPose: Record<string, { n: number; order: number; skin: number; holes: number }> = {};
const pairs = new Map<string, number>();
const worst: { score: number; who: Appearance; pose: string; note: string }[] = [];
const films = new Map<string, ReturnType<typeof film>>();
for (const [b, [body, build]] of bodies.entries()) {
  const shots = film(body, build); films.set(`${body}.${build}`, shots);
  const rows = covering(body, Number(q.get('rows') ?? 999));
  for (const [r, row] of rows.entries()) {
    const person: Appearance = { body, build, skin: (r + b) % 8, face: (r * 3 + b) % 10, hairColor: r % 8, items: { pants: r % 2 ? 'pants.work-grey' : 'pants.canvas-tan', boots: 'boots.riding-black', belt: 'belt.cartridge-brown', buckle: 'buckle.square-brass', ...(r % 3 ? { hat: 'hat.cattleman-trail' } : {}), ...(r % 4 === 1 ? { gloves: 'gloves.work-tan' } : {}) } };
    row.forEach((i) => { if (i) person.items[i.slot] = i.id; });
    for (const i of row) for (const hide of i?.hides ?? []) delete person.items[hide];
    const c = new CostumeClass(person, S);
    const { layers, has } = paintApart(c);
    totals.outfits++;
    for (const pose of poses) {
      const f = new FigureClass(c.body, c.hang, (id: string) => has.has(id));
      const frames = shots[pose]!;
      for (const { s, pose: p } of frames) f.apply(s, p, 1 / 60, 0.3);
      const last = frames[frames.length - 1]!;
      const e = inspect(f, c, layers, last.s);
      totals.frames++; totals.order += e.order; totals.skin += e.skin; totals.holes += e.holes;
      const pp = (perPose[pose] ??= { n: 0, order: 0, skin: 0, holes: 0 }); pp.n++; pp.order += e.order; pp.skin += e.skin; pp.holes += e.holes;
      e.pairs.forEach((n, k) => { const [x, y] = k.split(' over ') as [string, string]; const name = (slot: string): string => c.wears(slot as Slot)?.shape ?? slot; pairs.set(`${x}.${name(x)} over ${y}.${name(y)}`, (pairs.get(`${x}.${name(x)} over ${y}.${name(y)}`) ?? 0) + n / S / S); });
      const score = e.order + e.skin * 4 + e.holes * 4;
      if (score > 4) totals.badFrames++;
      worst.push({ score, who: person, pose, note: [...e.pairs].sort((m, n) => n[1] - m[1]).slice(0, 2).map(([k, n]) => `${k} ${Math.round(n / S / S)}`).join(', ') + (e.skin > 0.5 ? ` skin ${e.skin.toFixed(1)}` : '') + (e.holes > 0.5 ? ` holes ${e.holes.toFixed(1)}` : '') });
    }
    if (r % 20 === 19) await new Promise((ok) => setTimeout(ok));
  }
}
const per = (v: number, n = totals.frames): string => (v / n).toFixed(2);
const lines = [`${totals.outfits} outfits, ${totals.frames} frames, ${Math.round((performance.now() - started) / 1000)} s`, `units2 per frame: wrong order ${per(totals.order)}, stray skin ${per(totals.skin)}, holes ${per(totals.holes)}; frames with visible trouble ${((100 * totals.badFrames) / totals.frames).toFixed(1)} %`, ...Object.entries(perPose).map(([p, v]) => `${p.padEnd(10)} order ${per(v.order, v.n)} skin ${per(v.skin, v.n)} holes ${per(v.holes, v.n)}`), ...[...pairs].sort((a, b) => b[1] - a[1]).slice(0, Number(q.get('pairs') ?? 24)).map(([k, n]) => `${Math.round(n)} ${k}`)];
document.getElementById('t')!.textContent = lines.join('\n');
console.info(`LAYERS\n${lines.join('\n')}`);

const show = Number(q.get('show') ?? 0);
if (show) {
  const { dress } = (await load('dress')) as unknown as { dress: (...a: unknown[]) => Promise<Costume> };
  const { drawPose } = (await load('pictures')) as unknown as { drawPose: (ctx: CanvasRenderingContext2D, c: Costume, f: Figure, s: Solved, p: Pose) => void };
  // One frame per outfit, so that one bad pair does not fill the sheet.
  const taken = new Set<Appearance>(); const list = worst.sort((a, b) => b.score - a.score).filter((w) => !taken.has(w.who) && taken.add(w.who)).slice(0, show);
  for (const w of list) {
    const frames = films.get(`${w.who.body}.${w.who.build}`)![w.pose]!; const last = frames[frames.length - 1]!;
    const c = await dress(w.who, null, 3.4, [last.pose.face]);
    const f = new FigureClass(c.body, c.hang, (id: string) => c.has(id as never));
    for (const { s, pose } of frames) f.apply(s, pose, 1 / 60, 0.3);
    const k = Number(q.get('zoom') ?? 1.7); const canvas = document.createElement('canvas'); const [cw, ch] = [146, 128]; canvas.width = cw * 2; canvas.height = ch * 2; canvas.style.width = `${cw}px`;
    const ctx = canvas.getContext('2d')!; const n = last.s.neck; ctx.setTransform(k * 2, 0, 0, k * 2, cw - n.x * k * 2, ch * 0.9 - n.y * k * 2);
    drawPose(ctx, c, f, last.s, last.pose); c.destroy();
    const fig = document.createElement('figure'); fig.append(canvas); const cap = document.createElement('figcaption'); cap.textContent = `${Math.round(w.score)} ${w.pose} ${w.note} [${(['coat', 'bandana', 'neck'] as const).map((s) => w.who.items[s]?.split('.')[1] ?? '-').join(' ')}]`; fig.append(cap); document.getElementById('g')!.append(fig);
  }
}
(window as unknown as Record<string, unknown>).__ready = true;
console.info('LAYERS done');
