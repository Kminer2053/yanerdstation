// Only tier zero disables reflections, after the resolution reductions. The
// pixel budget also bounds the HDR target, its MSAA attachments and mipmaps.
const tiers = [
  {dpr: 1.22, pixels:   620_000, native: .78},
  {dpr: 1.60, pixels: 1_280_000, native: .90},
  {dpr: 2.00, pixels: 2_400_000, native: 1},
  {dpr: 3.00, pixels: 4_000_000, native: 1},
];
const positive = (n, fallback) => Number.isFinite(n) && n > 0 ? n : fallback;

export function createCommonsQuality({mobile=false, cores, memory, maxTextureSize, hdr=false}={}) {
  const cpu = positive(cores, Infinity), ram = positive(memory, Infinity);
  const edge = Math.min(4096, positive(maxTextureSize, 4096));
  // Touch input is not a GPU benchmark. All devices can reach every tier.
  const initial = cpu <= 2 || ram <= 2 || edge <= 2048 ? 0 : cpu <= 4 || ram <= 4 ? 1 : 2;
  const budget = ram <= 2 ? .45 : ram <= 4 ? .65 : mobile ? .8 : 1;
  // Only raise the render ceiling for a high precision GPU with room for
  // the RGBA16F mip chain, depth and mirror. A 4K target drops multisampling.
  const headroom = hdr && Number.isFinite(cores) && cpu >= 6 && ram >= 8 && edge >= 4096;
  const ceiling = mobile ? 4_000_000 : 8_294_400;
  const scale = [1,1.18,1.35];
  let usefulBoost=2;
  let boost=0, promotion=0, recovery=0, pressure=0;
  let mode = 'auto', level = initial;
  let previous, warmup, elapsed, frames, misses, slow, spare;
  let retry = 0, trial = 0;

  function ratio(width, height, dpr) {
    const w = positive(width, 1), h = positive(height, 1);
    const tier = tiers[level];
    const ceilingStep = level===3 && headroom ? boost : 0;
    const target = ceilingStep===2 ? ceiling : Math.min(ceiling, tier.pixels * budget * scale[ceilingStep] ** 2);
    const native = positive(dpr,1);
    // Do not trigger a resize when the native phone buffer is already full.
    usefulBoost=native>=2 && w*h*Math.min(native,3)**2<=tier.pixels*budget ? 0 : 2;
    const density = native >= 2 ? native : Math.min(2,native*scale[ceilingStep]);
    return Math.min(density * tier.native, tier.dpr,
      Math.sqrt(target / (w * h)), edge / Math.max(w, h));
  }

  // Discard partial windows at an idle, visibility, resize or capture boundary.
  // Keep the chosen tier and any retry delay, which only runs during gameplay.
  function reset() {
    pressure = promotion = 0;
    previous = null;
    warmup = .65;
    elapsed = frames = misses = slow = spare = 0;
  }
  reset();

  function setMode(next) {
    if (next === mode || !['auto', 'eco', 'full'].includes(next)) return;
    mode = next;
    level = mode === 'auto' ? initial : mode === 'full' ? tiers.length - 1 : 0;
    boost = headroom && mode==='full' ? 2 : 0;
    recovery = retry = trial = 0;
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
    // After reaching the highest effects tier, spend spare frames on detail.
    // Test resolution separately. Persistent pressure sheds extra pixels
    // before dropping the quality of geometry, contact shadows or reflections.
    recovery = Math.max(0,recovery-1.2);
    if(level===3 && headroom){
      promotion = fps>=52 && jank<.035 && !recovery ? promotion+1 : 0;
      pressure = fps<43 || jank>.10 ? pressure+1 : 0;
      if(boost && pressure>=2){
        boost--; recovery=27; reset(); return true;
      }
      if(boost<usefulBoost && promotion>=3){
        boost++; reset(); return true;
      }
    }
    // A smooth device capped at 30 Hz can also try a higher tier, more slowly.
    const gain = fps >= 48 && jank < .06 ? 1 : fps >= 29 && jank === 0 ? .5 : 0;
    spare = gain && !retry ? spare + gain : 0;
    if (level > 0 && slow >= 2) {
      boost=0; level--;
      retry = trial > 0 ? 24 : 6;
      trial = 0;
    } else if (level < tiers.length - 1 && spare >= 3) {
      level++;
      trial = 6;
    } else return false;
    reset();
    return true;
  }

  return {get level(){return level;}, get boost(){return boost;}, get low(){return level === 0;}, ratio, setMode, sample, reset};
}
