// 화면 밖에 그려 둔 차트를 PNG 로 바꾼다. 제목·범례·설명은 캔버스에 직접 쓴다.
import { donutSlices, fmtFull, fmtShort, type ChartModel, type ChartType } from "./core.ts";

const W = 800, PAD = 32, SCALE = 2;
const FONT = '"Pretendard Variable", Pretendard, "Segoe UI", "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
const SVG_PROPS = ["fill", "stroke", "stroke-width", "stroke-dasharray", "stroke-linecap", "stroke-linejoin", "fill-opacity", "font-size", "font-weight", "opacity", "text-anchor"];

type Opt = { stage: HTMLElement; model: ChartModel; type: ChartType; title: string; note: string; fold: boolean; numbers: "short" | "full" };

function wrap(c: CanvasRenderingContext2D, text: string, max: number, lines = 4): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(/(?<=\s)/)) {
      if (c.measureText(line + word).width <= max) { line += word; continue; }
      if (line.trim()) out.push(line.trimEnd());
      line = "";
      for (const ch of word) { if (c.measureText(line + ch).width > max) { out.push(line); line = ""; } line += ch; }
    }
    out.push(line.trimEnd());
  }
  return out.length > lines ? [...out.slice(0, lines - 1), out[lines - 1].slice(0, -1) + "…"] : out;
}

async function svgImage(svg: SVGSVGElement): Promise<{ img: HTMLImageElement; w: number; h: number }> {
  const copy = svg.cloneNode(true) as SVGSVGElement;
  const from = [svg, ...svg.querySelectorAll<SVGElement>("*")], to = [copy, ...copy.querySelectorAll<SVGElement>("*")];
  from.forEach((el, i) => {
    const cs = getComputedStyle(el);
    to[i].setAttribute("style", SVG_PROPS.map((p) => `${p}:${cs.getPropertyValue(p)}`).join(";"));
  });
  const w = svg.width.baseVal.value, h = svg.height.baseVal.value;
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  copy.setAttribute("viewBox", `0 0 ${w} ${h}`);
  copy.setAttribute("width", String(w * SCALE)); copy.setAttribute("height", String(h * SCALE));
  copy.style.fontFamily = '"Pretendard","Segoe UI","Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",sans-serif';
  const img = new Image();
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(copy));
  await img.decode();
  return { img, w, h };
}

export async function chartToPng(o: Opt): Promise<Blob> {
  await document.fonts.ready;
  const css = getComputedStyle(o.stage.querySelector("[data-palette]") ?? o.stage);
  const color = (i: number) => css.getPropertyValue(i < 6 ? `--c${i + 1}` : "--c-rest").trim() || "#888";
  const ink = "#1B1B1B", muted = "#5C5F66", line = "#E1E5EB";
  const fmt = o.numbers === "full" ? fmtFull : fmtShort;
  const probe = document.createElement("canvas").getContext("2d")!;
  probe.font = `600 26px ${FONT}`;
  const title = wrap(probe, o.title, W - PAD * 2, 3);
  probe.font = `400 15px ${FONT}`;
  // 축이 0에서 시작하지 않으면 그 사실을 그림에도 남긴다
  const foot = [o.stage.querySelector(".axis-note")?.textContent ?? "", o.note.trim()].filter(Boolean).join("\n");
  const note = foot ? wrap(probe, foot, W - PAD * 2, 6) : [];

  const svg = o.type === "table" ? null : o.stage.querySelector("svg");
  const pic = svg ? await svgImage(svg) : null;
  const slices = o.type === "donut" ? donutSlices(o.model, o.fold) : [];
  const rows = o.type === "table" ? Math.min(30, o.model.labels.length) : 0;
  const legend = ["bar", "line", "stack", "stack100", "area", "stackarea", "radar"].includes(o.type) && o.model.series.length > 1;

  // 범례 줄 나누기
  probe.font = `400 15px ${FONT}`;
  const items: { x: number; row: number; name: string; i: number }[] = [];
  if (legend) { let x = PAD, row = 0; o.model.series.forEach((s, i) => { const w = probe.measureText(s.name).width + 40; if (x + w > W - PAD && x > PAD) { x = PAD; row++; } items.push({ x, row, name: s.name, i }); x += w; }); }
  const legendH = legend ? (items[items.length - 1].row + 1) * 26 + 8 : 0;
  const top = PAD + title.length * 35 + 14;
  const bodyH = o.type === "donut" ? Math.max(pic?.h ?? 0, slices.length * 30 + 8) : o.type === "table" ? (rows + 1) * 34 + (o.model.labels.length > rows ? 30 : 0) : (pic?.h ?? 0);
  const H = top + legendH + bodyH + (note.length ? 20 + note.length * 23 : 0) + PAD;

  const canvas = document.createElement("canvas");
  canvas.width = W * SCALE; canvas.height = Math.ceil(H) * SCALE;
  const c = canvas.getContext("2d")!;
  c.scale(SCALE, SCALE);
  c.fillStyle = "#fff"; c.fillRect(0, 0, W, H);
  c.textBaseline = "middle";
  const text = (s: string, x: number, y: number, font: string, fill: string, align: CanvasTextAlign = "left") => { c.font = `${font} ${FONT}`; c.fillStyle = fill; c.textAlign = align; c.fillText(s, x, y); };
  const dot = (x: number, y: number, i: number) => { c.fillStyle = color(i); c.beginPath(); c.roundRect(x, y - 6, 12, 12, 3); c.fill(); };
  const fit = (s: string, max: number, font: string) => { c.font = `${font} ${FONT}`; if (c.measureText(s).width <= max) return s; let t = s; while (t && c.measureText(t + "…").width > max) t = t.slice(0, -1); return t + "…"; };

  title.forEach((t, i) => text(t, PAD, PAD + 16 + i * 35, "600 26px", ink));
  items.forEach((it) => { const y = top + 12 + it.row * 26; dot(it.x, y, it.i); text(it.name, it.x + 19, y, "400 15px", ink); });
  const y0 = top + legendH;
  if (o.type === "donut" && pic) {
    c.drawImage(pic.img, PAD, y0 + (bodyH - pic.h) / 2, pic.w, pic.h);
    const total = slices.reduce((a, b) => a + b.value, 0), lx = PAD + pic.w + 48, start = y0 + (bodyH - slices.length * 30) / 2 + 15;
    slices.forEach((s, i) => {
      const y = start + i * 30;
      dot(lx, y, i);
      text(fit(s.label + (s.folded ? ` (${s.folded}개 묶음)` : ""), W - PAD - 190 - lx, "400 16px"), lx + 21, y, "400 16px", ink);
      text(fmt(s.value), W - PAD - 72, y, "400 16px", muted, "right");
      text(`${((s.value / total) * 100).toFixed(1)}%`, W - PAD, y, "600 16px", ink, "right");
    });
  } else if (o.type === "table") {
    const cols = o.model.wide.slice(0, 8), n = cols.length, first = n > 3 ? 160 : 240, cw = (W - PAD * 2 - first) / n;
    c.fillStyle = "#F6F8FB"; c.fillRect(PAD, y0, W - PAD * 2, 34);
    text(fit(o.model.xName, first - 20, "400 15px"), PAD + 10, y0 + 17, "400 15px", muted);
    cols.forEach((s, j) => text(fit(s.name, cw - 16, "400 15px"), PAD + first + cw * (j + 1) - 10, y0 + 17, "400 15px", muted, "right"));
    for (let r = 0; r < rows; r++) {
      const y = y0 + 34 * (r + 1);
      c.fillStyle = line; c.fillRect(PAD, y, W - PAD * 2, 1);
      text(fit(o.model.labels[r], first - 20, "400 16px"), PAD + 10, y + 17, "400 16px", ink);
      cols.forEach((s, j) => text(fit(s.values[r] === null ? "값 없음" : fmtFull(s.values[r]!), cw - 16, "400 16px"), PAD + first + cw * (j + 1) - 10, y + 17, "400 16px", s.values[r] === null ? muted : ink, "right"));
    }
    if (o.model.labels.length > rows) text(`위에서부터 ${rows}행까지 담았어요 (전체 ${o.model.labels.length.toLocaleString("ko-KR")}행)`, PAD + 10, y0 + 34 * (rows + 1) + 16, "400 14px", muted);
  } else if (pic) c.drawImage(pic.img, PAD, y0, pic.w, pic.h);
  note.forEach((t, i) => text(t, PAD, y0 + bodyH + 30 + i * 23, "400 15px", muted));
  return new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("PNG 실패"))), "image/png"));
}

export function download(blob: Blob, name: string) {
  const a = document.createElement("a"), url = URL.createObjectURL(blob);
  a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
