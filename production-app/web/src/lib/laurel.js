// The two leafy branches around a festival's name, drawn from numbers. Used on the film's page and on the pictures people post.
const n1 = (v) => Math.round(v * 10) / 10;
/** SVG paths for both branches inside a box `w` by `h`, starting at `x`, `y`. The words go in the middle. */
export function laurelPaths(w, h, x = 0, y = 0) {
  const leaves = 9; const cx = w / 2; const cy = h * 0.46; const rx = w * 0.44; const ry = h * 0.46; const long = h * 0.17; const left = []; const at = (a) => [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
  const leaf = ([px, py], dir, size) => { const tip = [px + Math.cos(dir) * size, py + Math.sin(dir) * size]; const side = dir + Math.PI / 2; const mid = [(px + tip[0]) / 2, (py + tip[1]) / 2]; const b = size * 0.3; return [[px, py], [mid[0] + Math.cos(side) * b, mid[1] + Math.sin(side) * b], tip, [mid[0] - Math.cos(side) * b, mid[1] - Math.sin(side) * b]]; };
  for (let i = 0; i < leaves; i += 1) { const a = ((112 + (i * 108) / (leaves - 1)) * Math.PI) / 180; const p = at(a); const q = at(a + 0.02); const along = Math.atan2(q[1] - p[1], q[0] - p[0]); const size = long * (1 - i * 0.045); left.push(leaf(p, along - 0.62, size)); if (i < leaves - 1) left.push(leaf(p, along + 0.55, size * 0.82)); else left.push(leaf(p, along, size)); }
  const draw = (pts, flip) => { const f = ([a, b]) => `${n1(x + (flip ? w - a : a))} ${n1(y + b)}`; return `M${f(pts[0])}Q${f(pts[1])} ${f(pts[2])}Q${f(pts[3])} ${f(pts[0])}Z`; };
  return [left.map((p) => draw(p, false)).join(''), left.map((p) => draw(p, true)).join('')];
}
