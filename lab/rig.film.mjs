#!/usr/bin/env node
/**
 * Measures motion instead of admiring it.
 *   node lab/rig.film.mjs                 a table of every move in rig.moves.ts
 *   node lab/rig.film.mjs draw die-chest  only these
 *   node lab/rig.film.mjs --film out.png draw die-chest [--fps 30]   films them as strips with their speed curves
 * pop: the largest change of velocity within one step of 1/120 s that no blow and no landing explains (units per second).
 * peaks: when hips, chest, head and gun hand are fastest. All at once is what a puppet does.
 * frozen: the longest time a living body does not move at all.
 */
import { spawnSync } from 'node:child_process';
import { createServer } from 'vite';
const args = process.argv.slice(2);
const film = args.includes('--film') ? args.splice(args.indexOf('--film'), 2)[1] : null;
const fps = args.includes('--fps') ? args.splice(args.indexOf('--fps'), 2)[1] : '30';
if (film) {
  const r = spawnSync('node', ['tools/shot.mjs', `lab/rig.html?film=${args.join(',')}&fps=${fps}&real=1`, film, '--w', '1800', '--h', String(330 * args.length), '--wait', '300'], { stdio: 'inherit' });
  process.exit(r.status ?? 1);
}
const server = await createServer({ server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
const { MOVES, play, speeds, jolts, WATCHED, H } = await server.ssrLoadModule('/lab/rig.moves.ts');
const pad = (s, n) => String(s).padEnd(n);
console.log(pad('move', 15), pad('pop hips', 12), pad('pop head', 12), pad('pop hands', 12), pad('pop feet', 12), pad('peaks hips/chest/head/hand', 30), 'frozen');
let worst = 0;
for (const name of args.length ? args : Object.keys(MOVES)) {
  const m = MOVES[name];
  const { frames, contacts } = play(m);
  const calm = (n) => ![...(m.blows ?? []), ...contacts].some((b) => n * H >= b - 0.03 && n * H <= b + 0.06);
  const pop = (...bones) => { let top = 0; let when = 0; for (const b of bones) jolts(frames, b).forEach((v, n) => { if (v > top && calm(n)) { top = v; when = n * H; } }); worst = Math.max(worst, top); return `${top.toFixed(0)}@${when.toFixed(2)}`; };
  const from = m.blows && name.startsWith('d') && !name.startsWith('draw') ? m.blows[0] + 0.05 : 0.02;
  const peak = (b) => { const s = speeds(frames, b); let k = 0; s.forEach((v, n) => { if (v > s[k] && n * H > from) k = n; }); return (k * H).toFixed(2); };
  let still = 0; let longest = 0;
  for (let n = 1; n < frames.length; n++) { const move = Math.max(...WATCHED.map((b) => Math.hypot(frames[n][b].x - frames[n - 1][b].x, frames[n][b].y - frames[n - 1][b].y))); still = move < 0.004 ? still + H : 0; longest = Math.max(longest, still); }
  console.log(pad(name, 15), pad(pop('pelvis', 'chest'), 12), pad(pop('head'), 12), pad(pop('handN', 'handF', 'armN2', 'armF2'), 12), pad(pop('footN', 'footF', 'legN2', 'legF2'), 12), pad([peak('pelvis'), peak('chest'), peak('head'), peak('handN')].join(' '), 30), longest.toFixed(2));
}
await server.close();
