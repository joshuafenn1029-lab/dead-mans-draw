/**
 * The places, with two people in front of them and a camera you can put anywhere. Driven by lab/env.shots.mjs:
 * open a duel, step it, keep tiles, and lay them out on one sheet.
 */
import { combatStats } from '../src/combat';
import { weaponById } from '../src/content/weapons';
import { DuelScene } from '../src/duel/scene';
import { bossProfile, drifter } from '../src/enemies';
import { stage } from '../src/stage/stage';
import { layout, viewport } from '../src/stage/viewport';
import type { ArchetypeId, BossId, EnvironmentId, TimeOfDay } from '../src/types/common';
import { STANDARD_RULES } from '../src/types/duel';
import type { Settings } from '../src/types/profile';

const SETTINGS: Settings = { master: 0, music: 0, effects: 0, ambience: 0, mute: true, ignoreSilent: false, haptics: false, handed: 'right', trigger: 'release', sensitivity: 1, assist: 0.5, blood: 'full', finishers: 'full', shake: true, flashes: true, zoneLabel: true, quality: 'auto' };
interface Wanted { env: EnvironmentId; time: TimeOfDay; distance?: number; seed?: number; level?: number; boss?: BossId; archetype?: ArchetypeId; opening?: boolean; begin?: boolean }

layout();
await stage.init(document.getElementById('stage') as HTMLCanvasElement);
let scene: DuelScene;
let tiles: { canvas: HTMLCanvasElement; label: string }[] = [];
/** The camera is mine: the scene no longer moves it. */
let held = false;

const lab = {
  get scene() { return scene; },
  stage,
  async open(o: Wanted) {
    held = false;
    const seed = o.seed ?? 3;
    const enemy = o.boss ? bossProfile(o.boss) : drifter({ seed, territory: 'dustwater', level: o.level ?? 8, ...(o.archetype ? { archetype: o.archetype } : {}) });
    const next = await DuelScene.create({
      encounter: { id: 'lab', mode: 'practice', enemy, environment: o.env, time: o.time, distance: o.distance ?? 20, territory: 'dustwater', rules: STANDARD_RULES, stake: 1 }, seed, settings: SETTINGS,
      player: { name: 'Stranger', weaponId: 'frontier', stats: combatStats(weaponById('frontier')), appearance: { body: 'male', build: 'average', skin: 1, face: 0, hairColor: 2, items: { hat: 'hat.straw-worn', hair: 'hair.shaggy-loose', shirt: 'shirt.work-white', pants: 'pants.work-brown', boots: 'boots.plain-brown', belt: 'belt.plain-leather', buckle: 'buckle.square-brass' } } },
      onOver: () => {},
    });
    stage.show(next);
    scene = next;
    if (o.opening) scene.begin(); else if (o.begin !== false) scene.sim.begin();
    lab.step(0.05);
  },
  step(t: number, dt = 1 / 60) { for (let i = 0; i < t - 1e-9; i += dt) { stage.step(dt); } },
  /** Camera where I want it, the scene keeps its hands off. */
  hold(x: number, y: number, zoom: number, roll = 0) {
    if (!held) { held = true; scene.director.busy = true; scene.director.update = () => {}; scene.director.timeScale = 1; }
    scene.camera.cut(x, y, zoom, roll);
  },
  /** Keeps what is on the screen, or a part of it in screen pixels, blown up. */
  tile(label = '', clip?: [number, number, number, number], up = 1) {
    const c = stage.app.renderer.canvas as HTMLCanvasElement;
    stage.app.renderer.render(stage.app.stage);
    const r = c.width / viewport.get().w;
    const [x, y, w, h] = clip ?? [0, 0, viewport.get().w, viewport.get().h];
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(w * up); canvas.height = Math.round(h * up);
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(c, x * r, y * r, w * r, h * r, 0, 0, canvas.width, canvas.height);
    tiles.push({ canvas, label });
  },
  sheet(cols = 4): string {
    const w = Math.max(...tiles.map((t) => t.canvas.width));
    const h = Math.max(...tiles.map((t) => t.canvas.height));
    const page = document.createElement('canvas');
    page.width = cols * (w + 4); page.height = Math.ceil(tiles.length / cols) * (h + 4);
    const ctx = page.getContext('2d') as CanvasRenderingContext2D;
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, page.width, page.height);
    tiles.forEach((t, i) => {
      const [x, y] = [(i % cols) * (w + 4), Math.floor(i / cols) * (h + 4)];
      ctx.drawImage(t.canvas, x, y);
      if (!t.label) return;
      ctx.font = '13px sans-serif'; ctx.fillStyle = '#000b'; ctx.fillRect(x, y, ctx.measureText(t.label).width + 8, 18); ctx.fillStyle = '#fff'; ctx.fillText(t.label, x + 4, y + 13);
    });
    tiles = [];
    return page.toDataURL('image/jpeg', 0.9).split(',')[1] as string;
  },
};
export type Lab = typeof lab;
Object.assign(window, { lab, __ready: true });
