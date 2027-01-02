/**
 * Walking. The footprints are laid out first and the body walks over them, so a foot on the ground cannot slide and the last
 * step always ends in his stance. Everything is measured from his mark: `travel` is where the body is, 0 when he stands on it.
 */
import { lerp } from '../core/math';
import { clamp01, smooth, swell } from './motion';

export interface Foot { x: number; y: number; a: number }
/** Units of a full cycle, left and right. */
const CYCLE = 100;
/** Parts of a cycle in which each foot is in the air. */
const AIR = { N: [0.08, 0.5], F: [0.58, 1] } as const;

export class Walk {
  active = false;
  travel = 0;
  /** Cycles walked. */
  p = 0;
  readonly near: Foot = { x: 0, y: -9, a: 0 };
  readonly far: Foot = { x: 0, y: -9, a: 0 };
  /** Called when a foot takes his weight, with where it stands, character space. */
  onStep: (x: number, power: number) => void = () => {};
  private cycles = 0;
  private size = CYCLE;
  private speed = 0;
  private want = 62;
  private begun = 0;
  private endless = false;

  constructor(private readonly homeN: number, private readonly homeF: number) {}

  in(distance: number): void {
    this.cycles = Math.max(1, Math.round(distance / CYCLE));
    this.size = distance / this.cycles;
    this.endless = false;
    this.start(-distance);
  }
  off(): void { this.cycles = Infinity; this.size = CYCLE; this.endless = true; this.start(0); }
  hurry(): void { if (this.active && !this.endless) this.want = 190; }
  private start(at: number): void { this.active = true; this.p = 0; this.begun = at; this.travel = at; this.speed = 0; this.want = 62; this.place(); }

  step(h: number): void {
    if (!this.active) return;
    const left = (this.cycles - this.p) * this.size;
    // The last step is a slow one.
    const to = this.want * (this.endless ? 1 : lerp(0.5, 1, clamp01(left / 70)));
    this.speed += (to - this.speed) * (1 - Math.exp(-h * (this.p < 0.3 ? 4 : 6)));
    const was = this.p;
    this.p = Math.min(this.cycles, this.p + (this.speed * h) / this.size);
    this.place();
    for (const [side, foot] of [['N', this.near], ['F', this.far]] as const) { const e = AIR[side][1]; if (Math.floor(was - e) !== Math.floor(this.p - e) || (e === 1 && this.p >= this.cycles && was < this.cycles)) this.onStep(foot.x + 6, 0.3 + this.speed / 400); }
    if (this.p >= this.cycles) { this.active = false; this.travel = this.endless ? this.travel : 0; }
  }
  /** How much of the cycle this is, and how far into his stride. */
  get phase(): number { return this.p - Math.floor(this.p); }
  get stride(): number { return clamp01(this.speed / 55); }

  private place(): void {
    const { p, size } = this;
    this.travel = this.begun + p * size;
    this.foot(this.near, 'N', this.homeN, p);
    this.foot(this.far, 'F', this.homeF, p);
  }
  /** The print a foot leaves in cycle n, seen from the mark. The near one walks a little ahead of where it finally stands. */
  private print(home: number, n: number): number { const edge = n <= 0 || n >= this.cycles; return this.begun + n * this.size + home + (edge || home > 0 ? 0 : 9); }
  private foot(out: Foot, side: 'N' | 'F', home: number, p: number): void {
    const n = Math.min(Math.floor(p), this.cycles === Infinity ? 1e9 : this.cycles - 1);
    const u = p - n;
    const [lift, land] = AIR[side];
    const from = this.print(home, n);
    const to = this.print(home, n + 1);
    const roll = (x: number, a: number): void => {
      // Turning over the ball of the foot, which stays where it is.
      out.x = x + 18 - (18 * Math.cos(a) - 9 * Math.sin(a)) - this.travel; out.y = -(18 * Math.sin(a) + 9 * Math.cos(a)); out.a = a;
    };
    // Heel up before it leaves; the very first step starts from flat ground.
    if (u < lift) { roll(from, 0.42 * (side === 'N' && n === 0 ? smooth(u / lift) : smooth((u - lift + 0.13) / 0.13))); return; }
    if (u >= land) { roll(to, n + 1 < this.cycles ? 0.42 * smooth((u - 1 - lift + 0.13) / 0.13) : 0); return; }
    const k = (u - lift) / (land - lift);
    // Off the toe, through, and down on the heel.
    const a = lerp(0.42, -0.2, smooth(k / 0.72)) + 0.2 * smooth((k - 0.86) / 0.14);
    roll(lerp(from, to, k * k * (3 - 2 * k) * 0.75 + k * 0.25), Math.max(0, a));
    out.a = a;
    out.y -= 9.5 * swell(k, 0, 1) + Math.max(0, -a) * 8;
  }
}
