// Measure animation callback intervals, including scheduling and GPU backpressure.
// Keep the last complete window visible until the next one is ready.
export function frameMeter(label: HTMLElement) {
  const samples: number[] = [];
  let last = 0;
  function reset() {
    last = 0;
    samples.length = 0;
    label.textContent = "Measuring…";
  }
  return {
    toggle() {
      label.hidden = !label.hidden;
      reset();
    },
    reset,
    tick(now: number, width: number, height: number) {
      if (label.hidden) return;
      if (last) samples.push(now - last);
      last = now;
      if (samples.length < 120) return;
      samples.sort((a, b) => a - b);
      label.textContent = `${width} × ${height} · ${((samples[59] + samples[60]) / 2).toFixed(1)} ms median · ${samples[113].toFixed(1)} ms p95`;
      samples.length = 0;
    },
  };
}
