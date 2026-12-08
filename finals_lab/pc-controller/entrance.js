import { W, H, surface } from './scene.js';

export const entrances = {
  sounding: 'Sounding Line',
  filings: 'Iron Filings',
  capillary: 'Capillary',
  contact: 'Contact Print',
};

const clamp = x => Math.max(0, Math.min(1, x));
const smooth = x => { const t = clamp(x); return t * t * (3 - 2 * t); };
const tau = Math.PI * 2;
const paper = ['#44625f', '#69867a', '#a9b799', '#d8c896', '#ffe1a9'];

// Deterministic samples keep the pattern still between frames. Only their motion changes.
let seed = 17043;
function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
}
const grains = Array.from({length: 2400}, () => ({
  u: random(), v: random(), drift: random(), tone: Math.floor(random() * paper.length),
}));

function waitingPoint(kind, grain, time) {
  const {u, v, drift} = grain;
  const angle = tau * v;
  if (kind === 'filings') {
    const turn = angle + time * .55 + u * 5.3;
    const radius = (8 + 39 * Math.pow(Math.sin(Math.PI * u), 2)) * (.65 + .35 * drift);
    return [W * .5 + radius * Math.cos(turn), H * (.28 + .46 * u) + 8 * Math.sin(turn)];
  }
  if (kind === 'capillary') {
    const branch = Math.floor(v * 9) - 4;
    const split = .12 + Math.abs(branch) * .09;
    const fork = Math.max(0, u - split);
    const x = W * .5 + Math.sin(u * 6) * 8 + branch * fork * 18 + Math.sin(12 * u + branch) * fork * 4;
    const pulse = Math.sin(time * 1.15 - u * 9);
    return [x + (drift - .5) * (2 + fork * 8), H * (.81 - u * .52) + Math.abs(branch) * fork * 16 + pulse * 1.5];
  }
  if (kind === 'contact') {
    const fringe = Math.pow(drift, 5) * 26;
    return [W * .105 + Math.sin(angle + time * .65) * (1.1 + fringe), H * (.09 + u * .84)];
  }
  const spread = Math.pow(Math.abs(v - .5) * 2, 4);
  return [W * (.08 + .84 * u), H * .57 + Math.sin(u * 9 - time * .8) * (2 + 4 * Math.sin(u * Math.PI))
    + spread * (6 + 23 * drift) + Math.sin(u * 23 + time) * spread * 5];
}

// Arrival time at each destination pixel, ordered by range, depth, branching paths or exposure.
function arrival(kind, x, y, depth) {
  if (kind === 'contact') return .015 + .84 * x;
  if (kind === 'filings') return .055 + .6 * depth + .22 * Math.abs(x - .5) + .09 * y;
  if (kind === 'capillary') {
    const height = .84 - y;
    const axis = x - .5 - .023 * Math.sin(height * 12);
    const roots = Math.abs(axis);
    const forks = Math.abs(roots - Math.max(0, height - .07) * .43);
    return .02 + .54 * Math.abs(height) + .74 * Math.min(roots, forks) + .12 * depth;
  }
  return .035 + .58 * (1 - depth) + .19 * (1 - y) + .06 * Math.abs(x - .5);
}

export function createEntrance(kind) {
  const layer = surface(), painter = layer.getContext('2d');
  const wash = painter.createRadialGradient(W * .5, H * .54, 0, W * .5, H * .54, H * .67);
  wash.addColorStop(0, '#152a27'); wash.addColorStop(.58, '#0d1c1c'); wash.addColorStop(1, '#070e11');
  let source, image, timing, samples;

  function prepare(world) {
    source = world;
    image = painter.createImageData(W, H);
    image.data.set(world.color.data);
    timing = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      timing[i] = Math.round(228 * arrival(kind, x / W, y / H, world.depth[i] / 255));
    }
    samples = grains.map(({u, v}) => {
      const x = Math.floor(u * W), y = Math.floor(v * H), i = y * W + x;
      const rgb = world.color.data.subarray(i * 4, i * 4 + 3);
      return {x, y, at: timing[i] / 255, color: 'rgb(' + rgb.join(',') + ')'};
    });
  }

  return function paint(ctx, seconds, progress, world, reduced = false) {
    if (world && progress >= 1) { ctx.putImageData(world.color, 0, 0); return; }
    const p = smooth(progress), time = reduced ? 1 : seconds;
    ctx.fillStyle = wash; ctx.fillRect(0, 0, W, H);
    if (world && progress > 0) {
      if (source !== world) prepare(world);
      for (let i = 0, a = 3; i < timing.length; i++, a += 4) {
        image.data[a] = reduced ? 255 * p : (p * 255 - timing[i] - 13) * 7;
      }
      painter.putImageData(image, 0, 0);
      ctx.drawImage(layer, 0, 0);
    }
    const appear = reduced ? 1 : smooth(seconds / .55);
    const count = progress > 0 && !reduced ? grains.length : 1100;
    for (let i = 0; i < count; i++) {
      const g = grains[i];
      const [x, y] = waitingPoint(kind, g, time);
      let px = x, py = y, color = paper[g.tone];
      let opacity = appear * (.25 + .72 * g.drift) * (1 - p);
      if (world && p > 0 && !reduced) {
        const s = samples[i], move = smooth((p - s.at * .48) / .29);
        px += (s.x - x) * move; py += (s.y - y) * move;
        if (kind === 'filings') px += Math.sin(move * Math.PI) * (g.v - .5) * 90;
        if (move > .65) color = s.color;
        opacity = (.22 + .72 * g.drift) * (1 - smooth((p - s.at - .06) / .16));
        if (i >= 1100) opacity *= smooth(p / .16);
      }
      if (opacity < .01) continue;
      ctx.globalAlpha = opacity; ctx.fillStyle = color;
      const size = .7 + .85 * g.drift;
      ctx.fillRect(px, py, size, size);
    }
    if (kind === 'contact' && world && p > 0 && !reduced) {
      const x = W * ((p - 13 / 255) * 255 / 228 - .015) / .84;
      const fringe = ctx.createLinearGradient(x - 13, 0, x + 8, 0);
      fringe.addColorStop(0, 'rgba(111,196,180,0)');
      fringe.addColorStop(.46, 'rgba(111,196,180,.28)');
      fringe.addColorStop(.62, 'rgba(255,215,163,.55)');
      fringe.addColorStop(1, 'rgba(186,124,144,0)');
      ctx.globalAlpha = Math.sin(Math.PI * p);
      ctx.fillStyle = fringe; ctx.fillRect(x - 13, 0, 21, H);
      ctx.globalAlpha = .65 * Math.sin(Math.PI * p);
      ctx.fillStyle = '#ffe2ae'; ctx.fillRect(x, 0, 1, H);
    }
    ctx.globalAlpha = 1;
  };
}
