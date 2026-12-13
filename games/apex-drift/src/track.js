// Closed Catmull-Rom spline track generator and spatial projection helpers

export const TRACK_DEFS = [
  {
    id: 'midnight',
    name: 'Midnight Circuit',
    roadHalfWidth: 118,
    wallHalfWidth: 176,
    points: [
      { x: 0, y: -760 },
      { x: 680, y: -760 },
      { x: 1140, y: -420 },
      { x: 1080, y: 180 },
      { x: 660, y: 520 },
      { x: 180, y: 260 },
      { x: -320, y: 660 },
      { x: -960, y: 580 },
      { x: -1160, y: 40 },
      { x: -860, y: -560 },
    ],
  },
  {
    id: 'serpent',
    name: 'Serpent Canyon',
    roadHalfWidth: 108,
    wallHalfWidth: 162,
    points: [
      { x: -200, y: -820 },
      { x: 540, y: -840 },
      { x: 1060, y: -580 },
      { x: 760, y: -120 },
      { x: 1120, y: 360 },
      { x: 660, y: 780 },
      { x: -60, y: 540 },
      { x: -640, y: 820 },
      { x: -1160, y: 400 },
      { x: -780, y: -80 },
      { x: -1080, y: -560 },
    ],
  },
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x:
      0.5 *
      (2 * p1.x +
        (-p0.x + p2.x) * t +
        (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
        (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y:
      0.5 *
      (2 * p1.y +
        (-p0.y + p2.y) * t +
        (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
        (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

export class Track {
  constructor(def) {
    this.id = def.id;
    this.name = def.name;
    this.roadHalfWidth = def.roadHalfWidth;
    this.wallHalfWidth = def.wallHalfWidth;
    this.samples = [];
    this.totalLength = 0;

    const pts = def.points;
    const n = pts.length;
    const stepsPerSeg = 22;

    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n];
      const p1 = pts[i];
      const p2 = pts[(i + 1) % n];
      const p3 = pts[(i + 2) % n];
      for (let s = 0; s < stepsPerSeg; s++) {
        this.samples.push(catmullRom(p0, p1, p2, p3, s / stepsPerSeg));
      }
    }

    const total = this.samples.length;
    let cum = 0;
    for (let i = 0; i < total; i++) {
      const curr = this.samples[i];
      const prev = this.samples[(i - 1 + total) % total];
      const next = this.samples[(i + 1) % total];

      if (i > 0) {
        cum += Math.hypot(curr.x - prev.x, curr.y - prev.y);
      }

      const tx = next.x - prev.x;
      const ty = next.y - prev.y;
      const tLen = Math.hypot(tx, ty) || 1;
      curr.tx = tx / tLen;
      curr.ty = ty / tLen;
      curr.nx = -curr.ty;
      curr.ny = curr.tx;
      curr.cumLen = cum;
    }

    const last = this.samples[total - 1];
    const first = this.samples[0];
    this.totalLength = cum + Math.hypot(first.x - last.x, first.y - last.y);

    // Compute curvature for AI braking
    for (let i = 0; i < total; i++) {
      const a = this.samples[i];
      const b = this.samples[(i + 6) % total];
      const dot = a.tx * b.tx + a.ty * b.ty;
      a.curvature = Math.max(0, 1 - dot);
    }

    // Bounding box for minimap
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const p of this.samples) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    this.bounds = { minX, maxX, minY, maxY };
  }

  sampleAtIndex(idx) {
    const n = this.samples.length;
    return this.samples[((idx % n) + n) % n];
  }

  project(x, y) {
    const n = this.samples.length;
    let bestIdx = 0;
    let bestDistSq = Infinity;

    for (let i = 0; i < n; i++) {
      const s = this.samples[i];
      const dx = x - s.x;
      const dy = y - s.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestIdx = i;
      }
    }

    const pt = this.samples[bestIdx];
    const distToCenter = Math.sqrt(bestDistSq);
    return {
      idx: bestIdx,
      point: pt,
      distToCenter,
      progress: bestIdx / n,
    };
  }
}
