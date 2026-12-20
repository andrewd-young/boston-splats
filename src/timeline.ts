export const FIRST_YEAR = 1850;
export const LAST_YEAR = 2025;
export const TRANSITION_SECONDS = 1.05;
// The shader expects 45 vec4s, including slots just before and after the timeline.
const ORIGIN = FIRST_YEAR - 1;
const END = LAST_YEAR + 1;
const UNIFORM_SIZE = Math.ceil((END - ORIGIN + 1) / 4) * 4;

export class Timeline {
  readonly weights = new Float32Array(UNIFORM_SIZE);
  earliest: number;
  latest: number;

  constructor(year: number) {
    this.earliest = this.latest = year;
    this.advance(year, TRANSITION_SECONDS);
  }

  weightAt(year: number) {
    return this.weights[year - ORIGIN];
  }

  // A paused calendar still advances the animation. Reversals continue from
  // the current weights, and culling keeps both sides of a change visible.
  advance(year: number, seconds: number) {
    const step = seconds / TRANSITION_SECONDS;
    this.earliest = this.latest = year;
    for (let event = ORIGIN; event <= END; event++) {
      const current = this.weightAt(event);
      const weight = year >= event ? Math.min(1, current + step) : Math.max(0, current - step);
      this.weights[event - ORIGIN] = weight;
      if (weight < 1) this.earliest = Math.min(this.earliest, event - 1);
      if (weight > 0) this.latest = Math.max(this.latest, event);
    }
  }
}
