type RGB = [number, number, number];
function mix(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
function ramp(a: number, b: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// Approximate summer day. Local map axes are rotated 20 degrees from east/north.
export function lighting(minutes: number) {
  const rad = Math.PI / 180;
  const lat = 42.35 * rad,
    declination = 20 * rad;
  const hour = (minutes / 60 - 12.75) * 15 * rad;
  const east = -Math.cos(declination) * Math.sin(hour);
  const north =
    Math.cos(lat) * Math.sin(declination) - Math.sin(lat) * Math.cos(declination) * Math.cos(hour);
  const up =
    Math.sin(lat) * Math.sin(declination) + Math.cos(lat) * Math.cos(declination) * Math.cos(hour);
  const turn = 20 * rad;
  const sunDirection: RGB = [
    east * Math.sin(turn) - north * Math.cos(turn),
    up,
    east * Math.cos(turn) + north * Math.sin(turn),
  ];
  // Optical path through the air grows rapidly near the horizon.
  const airMass = 1 / Math.sqrt(Math.max(0, up) ** 2 + 0.003);
  const day = ramp(-0.16, 0.22, up);
  const twilight = ramp(-0.16, -0.01, up) * (1 - ramp(0.025, 0.39, up));
  const disk = ramp(-0.008, 0.009, up);
  const beam = (k: number) => disk * Math.exp(-k * airMass);
  const sunlight: RGB = [beam(0.055), beam(0.122), beam(0.255)];
  const skyTop = mix([0.004, 0.009, 0.026], [0.082, 0.205, 0.425], day);
  const horizon = mix(
    mix([0.034, 0.043, 0.086], [0.75, 0.83, 0.94], day),
    [0.78, 0.32, 0.17],
    twilight * 0.7,
  );
  const ambientLight = mix([0.102, 0.129, 0.204], [0.51, 0.56, 0.64], day);
  // Cosine-convolved constant and first-order terms of the sky palette.
  // The upper hemisphere is horizon + (skyTop - horizon) * up^0.55.
  const ground = mix([0.025, 0.028, 0.035], [0.17, 0.145, 0.12], day);
  const skyMean = horizon.map((value, i) => (value + (skyTop[i] - value) / 1.55) * 0.5);
  const skyAverage = ambientLight.map(
    (value, i) => 0.78 * value + 0.22 * (skyMean[i] + 0.5 * ground[i]),
  );
  const skyVertical = horizon.map(
    (value, i) => 0.42 * (0.5 * (value - ground[i]) + (skyTop[i] - value) / 2.55),
  );

  return {
    sunDirection,
    day,
    twilight,
    night: 1 - ramp(-0.065, 0.093, up),
    skyTop,
    horizon,
    sunlight,
    skyAverage,
    skyVertical,
  };
}
