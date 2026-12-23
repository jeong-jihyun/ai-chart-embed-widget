// 차트 그리기에 함께 쓰는 작은 함수
export const color = (i: number) => (i < 6 ? `var(--c${i + 1})` : "var(--c-rest)");
export const textW = (s: string, size = 13) => [...s].reduce((n, c) => n + (c.charCodeAt(0) > 0x2000 ? size * 0.96 : c === "%" ? size * 0.95 : /[0-9A-Zmw]/.test(c) ? size * 0.64 : size * 0.52), 0);
export const clip = (s: string, w: number, size = 13) => {
  if (textW(s, size) <= w) return s;
  let out = "";
  for (const c of s) { if (textW(out + c + "…", size) > w) break; out += c; }
  return out + "…";
};
/** 앞부분이 같은 긴 이름도 구별되게 가운데를 줄인다 */
export const clipMid = (s: string, w: number) => {
  if (textW(s) <= w) return s;
  const c = [...s];
  for (let keep = c.length - 1; keep > 2; keep--) {
    const tail = Math.ceil(keep / 2), t = c.slice(0, keep - tail).join("").trimEnd() + "…" + c.slice(-tail).join("").trimStart();
    if (textW(t) <= w) return t;
  }
  return clip(s, w);
};
export function ticks(min: number, max: number, count = 4) {
  if (min === max) max = min + 1;
  const raw = (max - min) / count, p = 10 ** Math.floor(Math.log10(raw)), f = raw / p;
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
  const lo = Math.floor(min / step + 1e-9), hi = Math.ceil(max / step - 1e-9);
  return Array.from({ length: hi - lo + 1 }, (_, i) => Number(((lo + i) * step).toPrecision(12)));
}
/** 기준선 쪽은 각지고 값 쪽만 둥근 막대 */
export function barPath(x: number, y: number, w: number, h: number, dir: "up" | "down" | "right" | "left") {
  const r = Math.min(4, w / 2, h / 2);
  if (dir === "up") return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
  if (dir === "down") return `M${x},${y}V${y + h - r}Q${x},${y + h} ${x + r},${y + h}H${x + w - r}Q${x + w},${y + h} ${x + w},${y + h - r}V${y}Z`;
  if (dir === "right") return `M${x},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h - r}Q${x + w},${y + h} ${x + w - r},${y + h}H${x}Z`;
  return `M${x + w},${y}H${x + r}Q${x},${y} ${x},${y + r}V${y + h - r}Q${x},${y + h} ${x + r},${y + h}H${x + w}Z`;
}
