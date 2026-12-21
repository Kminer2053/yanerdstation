// Only tier zero disables reflections, after the resolution reductions. The
// pixel budget also bounds the HDR target, its MSAA attachments and mipmaps.
const tiers = [
  {dpr: 1.22, pixels:   620_000, native: .78},
  {dpr: 1.60, pixels: 1_280_000, native: .90},
  {dpr: 2.00, pixels: 2_400_000, native: 1},
  {dpr: 3.00, pixels: 4_000_000, native: 1},
];
const positive = (n, fallback) => Number.isFinite(n) && n > 0 ? n : fallback;

export function createCommonsQuality({mobile=false, cores, memory, maxTextureSize}={}) {
  const cpu = positive(cores, Infinity), ram = positive(memory, Infinity);
  const edge = Math.min(4096, positive(maxTextureSize, 4096));
  // Touch input is not a GPU benchmark. All devices can reach every tier.
  const initial = cpu <= 2 || ram <= 2 || edge <= 2048 ? 0 : cpu <= 4 || ram <= 4 ? 1 : 2;
  const budget = ram <= 2 ? .45 : ram <= 4 ? .65 : mobile ? .8 : 1;
  let mode = 'auto', level = initial;
  let previous, warmup, elapsed, frames, misses, slow, spare;
  let retry = 0, trial = 0;

  function ratio(width, height, dpr) {
    const w = positive(width, 1), h = positive(height, 1);
    const tier = tiers[level];
    return Math.min(positive(dpr, 1) * tier.native, tier.dpr,
      Math.sqrt(tier.pixels * budget / (w * h)), edge / Math.max(w, h));
  }

  // Discard partial windows at an idle, visibility, resize or capture boundary.
  // Keep the chosen tier and any retry delay, which only runs during gameplay.
  function reset() {
    previous = null;
    warmup = .65;
    elapsed = frames = misses = slow = spare = 0;
  }
  reset();

  function setMode(next) {
    if (next === mode || !['auto', 'eco', 'full'].includes(next)) return;
    mode = next;
    level = mode === 'auto' ? initial : mode === 'full' ? tiers.length - 1 : 0;
    retry = trial = 0;
    reset();
  }

  // Call once per animation frame before drawing. Use the raw RAF clock in
  // seconds, never the simulation's clamped dt or an intentionally capped loop.
  function sample(time, continuous) {
    if (mode !== 'auto') return false;
    if (!continuous || !Number.isFinite(time)) {
      if (previous !== null) reset();
      return false;
    }
    const dt = time - previous;
    if (previous === null || dt <= 0 || dt > .5) {
      reset();
      previous = time;
      return false;
    }
    previous = time;
    if (warmup > 0) {
      warmup -= dt;
      return false;
    }
    elapsed += dt;
    frames++;
    if (dt > .040) misses++;
    if (elapsed < 1.2) return false;

    const fps = frames / elapsed, jank = misses / frames;
    retry = Math.max(0, retry - elapsed);
    trial = Math.max(0, trial - elapsed);
    elapsed = frames = misses = 0;
    slow = fps < 27 || jank > .20 ? slow + 1 : 0;
    // A smooth device capped at 30 Hz can also try a higher tier, more slowly.
    const gain = fps >= 48 && jank < .06 ? 1 : fps >= 29 && jank === 0 ? .5 : 0;
    spare = gain && !retry ? spare + gain : 0;
    if (level > 0 && slow >= 2) {
      level--;
      retry = trial > 0 ? 24 : 6;
      trial = 0;
    } else if (level < tiers.length - 1 && spare >= 3) {
      level++;
      trial = 6;
    } else return false;
    reset();
    return true;
  }

  return {get level(){return level;}, get low(){return level === 0;}, ratio, setMode, sample, reset};
}
