import { usesRaw, type AxisStart, type ChartModel, type ChartType } from "./core.ts";
import { SB_KEY, SB_URL } from "./config.ts";

/** 게시한 차트 한 벌. 독자에게 나가는 것은 이것뿐이다. */
export type EmbedData = {
  v: 1; model: ChartModel; type: ChartType; title: string; note: string;
  palette: string; axis: AxisStart; fold: boolean; numbers: "short" | "full";
  table: boolean; mark: boolean; theme: "light" | "dark";
};
export type EmbedOptions = Pick<EmbedData, "table" | "mark" | "theme">;

const USED: Partial<Record<ChartType, number>> = { donut: 1, treemap: 1, hist: 1, scatter: 2 };

/** 차트에 그린 열만 남긴다. 붙여넣은 원본, 쓰지 않은 열 이름, 합계 행은 내보내지 않는다. */
export function publicModel(m: ChartModel, type: ChartType, table: boolean): ChartModel {
  const wideType = type === "heatmap" || type === "table";
  const series = wideType ? [] : m.series.slice(0, USED[type] ?? m.series.length);
  return {
    xName: m.xName, xType: m.xType, labels: type === "hist" && !table ? m.labels.map((_, i) => `${i + 1}`) : m.labels, series,
    hiddenSeries: [], totalRows: [], duplicateLabels: 0, sorted: m.sorted, missingCells: 0, scaleGap: false,
    wide: wideType ? m.wide : table ? series : [], splitBy: null, split: m.split,
  };
}
export function makeEmbed(a: { model: ChartModel; raw?: ChartModel; type: ChartType; title: string; note: string; palette: string; axis: AxisStart; fold: boolean; numbers: "short" | "full" }, o: EmbedOptions): EmbedData {
  const table = o.table && a.type !== "table";
  return { v: 1, model: publicModel(usesRaw(a.type) ? a.raw ?? a.model : a.model, a.type, table), type: a.type, title: a.title, note: a.note.trim(), palette: a.palette, axis: a.axis, fold: a.fold, numbers: a.numbers, table, mark: o.mark, theme: o.theme };
}

/** DB(jsonb)는 칸 순서를 바꾸므로 순서를 맞춰 비교한다 */
export const same = (a: unknown, b: unknown) => stable(a) === stable(b);
const stable = (v: unknown): string =>
  Array.isArray(v) ? `[${v.map(stable).join()}]` : v && typeof v === "object" ? `{${Object.keys(v).sort().map((k) => `${k}:${stable((v as Record<string, unknown>)[k])}`).join()}}` : JSON.stringify(v) ?? "null";

const ABC = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789"; // 헷갈리는 글자(0·O, 1·l·I) 제외
export function newCode(): string {
  let out = "";
  while (out.length < 12) for (const b of crypto.getRandomValues(new Uint8Array(24))) if (b < 224 && out.length < 12) out += ABC[b % 56];
  return out;
}
export const isCode = (s: string) => /^[A-Za-z0-9]{12}$/.test(s);

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\s+/g, " ");
export const embedCode = (url: string, title: string, height: number) =>
  `<iframe src="${url}" title="${esc(title)}" width="100%" height="${height}" style="border:0;display:block;max-width:760px" loading="lazy"></iframe>`;

/* ---------- 볼 수 있는 사람 ---------- */
export type Scope = "public" | "link" | "private";
export const SCOPE_NAME: Record<Scope, string> = { public: "검색에도 공개", link: "링크를 아는 사람", private: "나만" };
export const MAX_DOMAINS = 10;

/** 주소를 붙여넣어도 사이트 이름만 남긴다. https://www.a.com/글 → a.com */
export function cleanDomain(input: string): string | null {
  const s = input.trim();
  if (!s || /\s/.test(s)) return null;
  try {
    const h = new URL(/^[a-z]+:\/\//i.test(s) ? s : `https://${s}`).hostname.toLowerCase().replace(/^www\./, "").replace(/\.$/, "");
    return h.length <= 120 && /^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*$/.test(h) ? h : null;
  } catch { return null; }
}
/** 적어 둔 사이트이거나 그 아래 주소인지 (a.com 이면 blog.a.com 도 된다) */
export const hostAllowed = (host: string, domains: string[]) => domains.some((d) => host === d || host.endsWith(`.${d}`));
/** 브라우저가 지키는 규칙(CSP): 이 사이트들 안에서만 열린다 */
export const frameRule = (domains: string[]) => `frame-ancestors 'self' ${domains.filter((d) => cleanDomain(d) === d).flatMap((d) => [`https://${d}`, `https://*.${d}`, `http://${d}`, `http://*.${d}`]).join(" ")}`.trim();
export const hostOf = (url: string | null) => { try { return url ? new URL(url).hostname.toLowerCase() : ""; } catch { return ""; } };

export async function rpc<T>(name: string, body: object, ms = 8000): Promise<T> {
  const r = await fetch(`${SB_URL}/rest/v1/rpc/${name}`, { method: "POST", cache: "no-store", signal: AbortSignal.timeout(ms), headers: { apikey: SB_KEY, "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`${name} ${r.status}`);
  const t = await r.text();
  return (t ? JSON.parse(t) : null) as T;
}
