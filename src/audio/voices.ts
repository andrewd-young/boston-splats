// SPDX-License-Identifier: MIT
import type { Floor, surroundings } from "./field.ts";
import { random } from "../generation/geography.ts";

// Eight 300 ms takes per surface in shoe.wav. Softer ground absorbs
// the upper part of the same shoe strike.
const shoe: Record<Floor, [group: number, cutoff: number, gain: number, speed: number]> = {
  concrete: [0, 2050, 0.91, 0.96],
  brick: [1, 1650, 1.13, 0.91],
  stone: [1, 2350, 0.91, 0.98],
  asphalt: [0, 1500, 0.97, 0.94],
  wood: [2, 1550, 0.7, 0.96],
  grass: [0, 620, 0.62, 0.9],
  leaves: [0, 840, 0.66, 0.92],
  gravel: [0, 1350, 0.78, 0.94],
  earth: [0, 1050, 0.76, 0.94],
};
// Keep the impact and the surface movement separate. The latter is
// deliberately quieter than the shoe, particularly on packed soil.
const cover: Partial<Record<Floor, [group: number, gain: number]>> = {
  leaves: [0, 0.5],
  grass: [1, 0.22],
  gravel: [2, 0.44],
  earth: [2, 0.14],
};
const takes = 8,
  duration = 0.3;
const rate = 24000;
function nextTake(previous: number, count: number, rand: () => number) {
  return previous < 0
    ? Math.floor(rand() * count)
    : (previous + 1 + Math.floor(rand() * (count - 1))) % count;
}
export function voices(ctx: BaseAudioContext, out: AudioNode) {
  const rand = random("Boston summer");
  function clip(duration: number) {
    return ctx.createBuffer(1, Math.ceil(duration * rate), rate);
  }
  function play(
    buffer: AudioBuffer,
    volume: number,
    pan: number,
    speed = 1,
    offset = 0,
    loop = false,
    duration?: number,
    delay = 0,
    destination = out,
  ) {
    const source = ctx.createBufferSource(),
      gain = ctx.createGain(),
      place = ctx.createStereoPanner();
    source.buffer = buffer;
    source.loop = loop;
    source.playbackRate.value = speed;
    gain.gain.value = volume;
    place.pan.value = pan;
    source.connect(place).connect(gain).connect(destination);
    source.start(ctx.currentTime + delay, offset, duration);
    return { level: gain.gain, pan: place.pan, rate: source.playbackRate };
  }
  // Two low passes split broadband noise into distant rumble and upper detail.
  const city = clip(5.7),
    wind = clip(7.9);
  for (const buffer of [city, wind]) {
    const samples = buffer.getChannelData(0);
    let low = 0,
      mid = 0,
      flutter = 0,
      target = 0,
      rustle = 0;
    for (let i = 0; i < samples.length; i++) {
      const n = rand() * 2 - 1;
      low += 0.033 * (n - low);
      mid += 0.32 * (n - mid);
      if (rand() < 0.001) target = rand();
      flutter += 0.00018 * (target - flutter);
      rustle += 0.16 * (mid - low - rustle);
      const fade = Math.min(1, i / 80, (samples.length - i - 1) / 80);
      samples[i] =
        fade * (buffer === city ? low * 2 + 0.14 * mid : rustle * (0.32 + 0.44 * flutter));
    }
  }
  const far = play(city, 0, -0.52, 0.76, 0, true),
    near = play(city, 0, 0.52, 1.06, 0, true);
  const canopy = play(wind, 0, 0, 0.88, 0, true),
    breeze = play(wind, 0, 0, 1.14, 0, true);

  const shoeRand = random("soft soles");
  let steps: AudioBuffer | undefined, ground: AudioBuffer | undefined;
  const coverRand = random("ground cover");
  let lastCover = -1;
  let last = -1;
  const filters = new Map<Floor, BiquadFilterNode>();
  function step(floor: Floor, force: number, damp = 0) {
    if (!steps) return;
    const [group, cutoff, gain, speed] = shoe[floor];
    let filter = filters.get(floor);
    if (!filter) {
      filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = cutoff;
      filter.Q.value = -3;
      filter.connect(out);
      filters.set(floor, filter);
    }
    last = nextTake(last, takes, shoeRand);
    const strength = Math.abs(force);
    const pitch = speed * (0.954 + 0.06 * shoeRand() + 0.04 * strength);
    // Keep walking audible through traffic, with a smaller rise into a run.
    const impact = 0.079 + 0.06 * strength;
    const volume = gain * impact * (0.93 + 0.14 * shoeRand());
    const offset = (group * takes + last) * duration;
    const pan = Math.sign(force) * 0.055;
    play(steps, volume, pan, pitch, offset, false, duration, 0, filter);
    const layer = cover[floor];
    if (!layer || !ground) return;
    lastCover = nextTake(lastCover, takes, coverRand);
    const level = layer[1] * impact * (0.78 + 0.36 * coverRand()) * (1 - 0.65 * damp);
    const speedFactor = 0.91 + 0.12 * coverRand() + 0.08 * strength - 0.1 * damp;
    play(
      ground,
      level,
      pan,
      speedFactor,
      (layer[0] * takes + lastCover) * duration,
      false,
      duration,
    );
  }
  // One local file with two-second phrases, each faded to silence at the edges.
  let robin: AudioBuffer | undefined;
  type Layer = ReturnType<typeof play>;
  let highway: Layer | undefined, river: Layer | undefined, ripple: Layer | undefined;
  async function load(url: URL, use: (clip: AudioBuffer) => void) {
    try {
      const response = await fetch(url);
      if (!response.ok) throw Error(response.statusText);
      use(await ctx.decodeAudioData(await response.arrayBuffer()));
    } catch {
      // Independent layers can still play if a file is missing.
      console.warn("Could not load environmental audio", url.pathname);
    }
  }
  const ready = Promise.all([
    load(new URL("./shoe.wav", import.meta.url), (buffer) => {
      steps = buffer;
    }),
    load(new URL("./cover.wav", import.meta.url), (buffer) => {
      ground = buffer;
    }),
    load(new URL("./robin.wav", import.meta.url), (buffer) => {
      robin = buffer;
    }),
    load(new URL("./traffic.wav", import.meta.url), (buffer) => {
      highway = play(buffer, 0, 0, 1, 0, true);
    }),
    load(new URL("./shore.wav", import.meta.url), (buffer) => {
      river = play(buffer, 0, 0, 1, 0, true);
      ripple = play(buffer, 0, 0, 0.91, 13, true);
    }),
  ]);
  let phrase = -1;
  function song(pan: number, volume: number, delay = 0) {
    if (!robin) return;
    const count = Math.round(robin.duration / 2);
    phrase = nextTake(phrase, count, rand);
    play(robin, volume, pan, 1, phrase * 2, false, 2, delay);
  }
  function pass(pan: number, volume: number) {
    const t = ctx.currentTime,
      dir = rand() < 0.5 ? 1 : -1;
    const car = play(city, 0, pan * 0.56 - dir * 0.4, 0.91 + rand() * 0.2);
    car.level.linearRampToValueAtTime(volume, t + 2.4);
    car.level.linearRampToValueAtTime(0, t + 5.1);
    car.pan.linearRampToValueAtTime(pan * 0.56 + dir * 0.4, t + 4.7);
    car.rate.setValueAtTime(car.rate.value, t + 2);
    car.rate.linearRampToValueAtTime(car.rate.value * 0.92, t + 2.9);
  }
  function bed(field: ReturnType<ReturnType<typeof surroundings>>, day: number) {
    const { traffic, road, leaves, side, water, bank, wash, bearing } = field;
    const t = ctx.currentTime;
    function mix(layer: Layer | undefined, gain: number, pan: number, fade: number) {
      if (!layer) return;
      layer.level.setTargetAtTime(gain, t, fade);
      layer.pan.setTargetAtTime(pan, t, 0.2);
    }
    // Local tire noise fades before the diffuse sound of arterial roads.
    const local = (0.007 + (0.014 + 0.019 * wash) * traffic) * (0.49 + 0.51 * day);
    far.level.setTargetAtTime(local * (1 - 0.6 * road), t, 0.55);
    near.level.setTargetAtTime(local * (1 + 0.6 * road), t, 0.55);
    mix(highway, (0.014 + 0.082 * wash) * (0.55 + 0.45 * day), bearing * 0.66, 0.95);
    const swell = 0.5 + 0.5 * Math.sin(t * 0.32);
    mix(river, water * (0.039 + 0.013 * swell), bank * 0.78, 0.4);
    mix(ripple, water * (0.028 - 0.011 * swell), bank * 0.46 - 0.18, 0.55);
    const gust = 0.61 + 0.23 * Math.sin(t * 0.42) + 0.16 * Math.sin(t * 0.93);
    mix(canopy, 0.058 * gust * leaves, side * 0.75, 0.83);
    mix(breeze, 0.004 + 0.021 * leaves * (1 - gust), -0.52 * side, 1);
  }
  return { step, song, pass, bed, ready };
}
