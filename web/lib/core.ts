// 한눈(GLANCE) 계산 엔진 — 화면과 무관한 순수 함수만 둔다. (기능정의서 3·4장 규칙)
// 1단계: parseTable, detectColumnTypes, rankChartTypes, prepareChart

export type ColType = "date" | "number" | "category";
export type Role = ColType | "skip";
export type ChartType = "bar" | "line" | "donut" | "table";

export type ParsedTable = {
  columns: string[];
  rows: string[][];
  delimiter: "tab" | "comma" | "semicolon" | "pipe";
  raggedRows: number; // 칸 수가 제목 줄과 다른 행
  headerGuessed: boolean; // 첫 줄이 모두 숫자라 열 이름을 대신 붙였는지
};
export type ParseResult = { ok: true; table: ParsedTable } | { ok: false; error: string };

export type ColumnInfo = {
  name: string;
  type: ColType;
  missing: number;
  unreadable: number; // 숫자·날짜 열인데 읽지 못한 칸
  sample: string;
};

export const MAX_ROWS = 5000;
export const MAX_SERIES = 6;
export const MAX_SLICES = 7;

const MISSING = new Set(["", "-", "–", "—", "n/a", "na", "null", "nan", "없음", "#n/a", "#div/0!", "#ref!", "#value!"]);
export const isMissing = (v: string | undefined) => MISSING.has((v ?? "").trim().toLowerCase());

/* ---------- 숫자·날짜 읽기 ---------- */

const UNIT = /(원|명|개|건|회|점|곳|대|권|병|잔|시간|분|초|세|배|위|팀|가구|호|달러|엔|유로|kg|g|km|m|cm|mm|l|ml|kb|mb|gb|tb|%p|%|p)$/i;

export function parseNumber(raw: string): number | null {
  let s = raw.trim().replace(/\u00a0/g, " ").replace(/−/g, "-");
  if (isMissing(s)) return null;
  let sign = 1;
  const paren = s.match(/^\((.+)\)$/); // 회계식 음수 (1,200)
  if (paren) { sign = -1; s = paren[1]; }
  if (/^△\s*/.test(s)) { sign = -1; s = s.replace(/^△\s*/, ""); }
  s = s.replace(/^([+-]?)\s*[₩\\$€¥£]\s*/, "$1").replace(UNIT, "").trim();
  let mult = 1;
  const big = s.match(/(천|만|백만|천만|억|조)$/);
  if (big) {
    mult = { 천: 1e3, 만: 1e4, 백만: 1e6, 천만: 1e7, 억: 1e8, 조: 1e12 }[big[1]]!;
    s = s.slice(0, -big[1].length).trim();
  }
  if (!/^[+-]?(\d{1,3}(,\d{3})+|\d+)?(\.\d+)?(e[+-]?\d+)?$/i.test(s) || !/\d/.test(s)) return null;
  const n = Number(s.replace(/,/g, "")) * sign * mult;
  // 1.1억처럼 단위를 곱할 때 생기는 소수 오차 정리
  return Number.isFinite(n) ? (mult === 1 ? n : Number(n.toPrecision(15))) : null;
}

const EN_MONTH = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** 날짜로 읽히면 정렬용 숫자(연도가 없으면 full=false), 아니면 null */
export function parseDate(raw: string): { key: number; full: boolean } | null {
  const s = raw.trim().replace(/\s+/g, " ").replace(/^['’](\d{2})/, "20$1");
  if (!s) return null;
  const mk = (y: number, m = 1, d = 1) => {
    if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1000 || y > 2999) return null;
    return { key: y * 10000 + m * 100 + d, full: true };
  };
  let m = s.match(/^(\d{4})\s*[-./]\s*(\d{1,2})(?:\s*[-./]\s*(\d{1,2})\.?)?(?:[T ]\d{1,2}:\d{2}.*)?$/);
  if (m) return mk(+m[1], +m[2], m[3] ? +m[3] : 1);
  m = s.match(/^(\d{4})\s*년(?:\s*(\d{1,2})\s*월)?(?:\s*(\d{1,2})\s*일)?$/);
  if (m) return mk(+m[1], m[2] ? +m[2] : 1, m[3] ? +m[3] : 1);
  m = s.match(/^(\d{4})\s*년?\s*[-./]?\s*([1-4])\s*분기$/) || s.match(/^(\d{4})\s*[-./]?\s*Q([1-4])$/i);
  if (m) return mk(+m[1], (+m[2] - 1) * 3 + 1);
  m = s.match(/^Q([1-4])\s*[-./]?\s*(\d{4})$/i);
  if (m) return mk(+m[2], (+m[1] - 1) * 3 + 1);
  m = s.match(/^([a-z]{3})[a-z]*\.?\s*[-,]?\s*(\d{4})$/i);
  if (m && EN_MONTH.includes(m[1].toLowerCase())) return mk(+m[2], EN_MONTH.indexOf(m[1].toLowerCase()) + 1);
  // 연도 없는 표기 — 순서를 알 수 없으니 붙여넣은 순서를 지킨다
  m = s.match(/^(\d{1,2})\s*월(?:\s*(\d{1,2})\s*일)?$/) || s.match(/^(\d{1,2})\/(\d{1,2})$/);
  if (m && +m[1] >= 1 && +m[1] <= 12 && (!m[2] || (+m[2] >= 1 && +m[2] <= 31))) return { key: +m[1] * 100 + (m[2] ? +m[2] : 1), full: false };
  m = s.match(/^([1-4])\s*분기$/) || s.match(/^Q([1-4])$/i);
  if (m) return { key: +m[1] * 100, full: false };
  if (/^[a-z]{3,9}\.?$/i.test(s)) {
    const i = EN_MONTH.indexOf(s.slice(0, 3).toLowerCase());
    const long = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
    if (i >= 0 && long[i].startsWith(s.toLowerCase().replace(".", ""))) return { key: (i + 1) * 100, full: false };
  }
  return null;
}

const isYear = (v: string) => /^(19|20)\d{2}$/.test(v.trim());

/* ---------- 표 읽기 (FR-001) ---------- */

function splitDelimited(text: string, d: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
      else cell += c;
    } else if (c === '"' && cell.trim() === "") { quoted = true; cell = ""; }
    else if (c === d) { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  row.push(cell); rows.push(row);
  return rows.map((r) => r.map((x) => x.trim())).filter((r) => r.some((x) => x !== ""));
}

function pickDelimiter(text: string): ParsedTable["delimiter"] {
  const lines = text.split("\n").filter((l) => l.trim()).slice(0, 20);
  if (lines.length && lines.filter((l) => l.includes("\t")).length >= lines.length / 2) return "tab";
  if (lines.length && lines.every((l) => l.includes("|"))) return "pipe";
  const n = (d: string) => lines.filter((l) => l.includes(d)).length;
  return n(";") > n(",") ? "semicolon" : "comma";
}

export function parseTable(input: string): ParseResult {
  const text = input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").replace(/^\n+|\s+$/g, "");
  if (!text.trim()) return { ok: false, error: "표를 붙여넣거나 CSV 파일을 골라 주세요" };
  const delimiter = pickDelimiter(text);
  let grid = splitDelimited(text, { tab: "\t", comma: ",", semicolon: ";", pipe: "|" }[delimiter]);
  if (delimiter === "pipe") {
    grid = grid
      .map((r) => { const a = [...r]; if (a[0] === "") a.shift(); if (a[a.length - 1] === "") a.pop(); return a; })
      .filter((r) => !r.every((x) => /^:?-{2,}:?$/.test(x)));
  }
  // 오른쪽 끝이 통째로 빈 열은 버린다 (엑셀에서 넓게 복사한 경우)
  let width = Math.max(...grid.map((r) => r.length));
  while (width > 1 && grid.every((r) => !r[width - 1])) width--;
  if (width < 2) return { ok: false, error: "열이 2개 이상인 표를 붙여넣어 주세요" };

  const first = grid[0];
  const headerGuessed = first.filter(Boolean).length >= 2 && first.filter(Boolean).every((x) => parseNumber(x) !== null && !isYear(x));
  const body = headerGuessed ? grid : grid.slice(1);
  const seen = new Map<string, number>();
  const columns = Array.from({ length: width }, (_, i) => {
    const base = (!headerGuessed && first[i]) || `열 ${i + 1}`;
    const k = (seen.get(base) ?? 0) + 1;
    seen.set(base, k);
    return k > 1 ? `${base} (${k})` : base;
  });
  if (body.length < 2) return { ok: false, error: "제목 줄을 빼고 2행 이상 필요해요" };
  if (body.length > MAX_ROWS) return { ok: false, error: `표는 5,000행까지 쓸 수 있어요 (지금 ${body.length.toLocaleString("ko-KR")}행)` };
  const raggedRows = body.filter((r) => r.slice(width).some(Boolean) || r.length < first.length || r.length > first.length && r.slice(first.length).some(Boolean)).length;
  const rows = body.map((r) => Array.from({ length: width }, (_, i) => r[i] ?? ""));
  return { ok: true, table: { columns, rows, delimiter, raggedRows, headerGuessed } };
}

/* ---------- 열 종류 판별 (FR-002): 값의 90% 이상 기준 ---------- */

export function detectColumnTypes(table: ParsedTable): ColumnInfo[] {
  return table.columns.map((name, c) => {
    const vals = table.rows.map((r) => r[c]);
    const filled = vals.filter((v) => !isMissing(v));
    const missing = vals.length - filled.length;
    const sample = filled[0] ?? "";
    const base = { name, missing, sample };
    if (!filled.length) return { ...base, type: "category" as const, unreadable: 0 };
    const share = (n: number) => n / filled.length;
    const years = filled.filter(isYear);
    const yearHeader = /(연도|년도|year|^년$|^해$)/i.test(name);
    const ascending = years.length === filled.length && years.every((v, i) => i === 0 || +v > +years[i - 1]);
    if (share(years.length) >= 0.9 && (yearHeader || (c === 0 && ascending)))
      return { ...base, type: "date" as const, unreadable: filled.length - years.length };
    const dates = filled.filter((v) => parseDate(v)).length;
    if (share(dates) >= 0.9) return { ...base, type: "date" as const, unreadable: filled.length - dates };
    const nums = filled.filter((v) => parseNumber(v) !== null).length;
    if (share(nums) >= 0.9) return { ...base, type: "number" as const, unreadable: filled.length - nums };
    return { ...base, type: "category" as const, unreadable: 0 };
  });
}

/* ---------- 차트에 그릴 모양으로 정리 ---------- */

export type PrepareOptions = { roles: Role[]; dropTotal: boolean; mergeDuplicates: boolean };
export type Series = { name: string; values: (number | null)[] };
export type ChartModel = {
  xName: string;
  xType: "date" | "category" | "row";
  labels: string[];
  series: Series[];
  hiddenSeries: string[]; // MAX_SERIES 를 넘어 그리지 않은 숫자 열
  totalRows: string[]; // 합계로 보이는 행 이름
  duplicateLabels: number; // 여러 번 나온 항목 수
  sorted: boolean; // 날짜 순서로 다시 놓았는지
  missingCells: number;
  scaleGap: boolean; // 열끼리 숫자 크기가 20배 넘게 차이
};

const TOTAL = /^(합계|총계|소계|총합|총합계|전체|계|total|grand total|sum)$/i;

export function prepareChart(table: ParsedTable, opt: PrepareOptions): ChartModel | null {
  const idx = (t: Role) => opt.roles.map((r, i) => (r === t ? i : -1)).filter((i) => i >= 0);
  const nums = idx("number");
  if (!nums.length) return null;
  const dateCol = idx("date")[0], catCol = idx("category")[0];
  const x = dateCol ?? catCol;
  const xType: ChartModel["xType"] = dateCol !== undefined ? "date" : catCol !== undefined ? "category" : "row";
  let rows = table.rows.map((r, i) => ({
    label: x === undefined ? `${i + 1}행` : r[x] || "(이름 없음)",
    values: nums.map((c) => parseNumber(r[c])),
  }));
  const totals = x === undefined ? [] : rows.filter((r) => TOTAL.test(r.label.replace(/\s/g, "")) || TOTAL.test(r.label));
  if (opt.dropTotal && totals.length && rows.length - totals.length >= 1) rows = rows.filter((r) => !totals.includes(r));

  const count = new Map<string, number>();
  rows.forEach((r) => count.set(r.label, (count.get(r.label) ?? 0) + 1));
  const duplicateLabels = x === undefined ? 0 : [...count.values()].filter((n) => n > 1).length;
  if (opt.mergeDuplicates && duplicateLabels) {
    const m = new Map<string, (number | null)[]>();
    rows.forEach((r) => {
      const p = m.get(r.label);
      m.set(r.label, p ? p.map((v, i) => (v === null ? r.values[i] : r.values[i] === null ? v : v + r.values[i]!)) : [...r.values]);
    });
    rows = [...m].map(([label, values]) => ({ label, values: values.map((v) => (v === null ? null : Number(v.toPrecision(15)))) }));
  }

  let sorted = false;
  if (xType === "date") {
    const keys = rows.map((r) => (isYear(r.label) ? { key: +r.label * 10000, full: true } : parseDate(r.label)));
    if (keys.every((k) => k?.full) && keys.some((k, i) => i > 0 && k!.key < keys[i - 1]!.key)) {
      rows = rows.map((r, i) => ({ r, k: keys[i]!.key })).sort((a, b) => a.k - b.k).map((o) => o.r);
      sorted = true;
    }
  }
  const all: Series[] = nums.map((c, i) => ({ name: table.columns[c], values: rows.map((r) => r.values[i]) }));
  const series = all.slice(0, MAX_SERIES);
  const peaks = series.map((s) => Math.max(0, ...s.values.map((v) => Math.abs(v ?? 0)))).filter((p) => p > 0);
  return {
    xName: x === undefined ? "행" : table.columns[x],
    xType, labels: rows.map((r) => r.label), series,
    hiddenSeries: all.slice(MAX_SERIES).map((s) => s.name),
    totalRows: totals.map((t) => t.label), duplicateLabels, sorted,
    missingCells: series.reduce((n, s) => n + s.values.filter((v) => v === null).length, 0),
    scaleGap: peaks.length > 1 && Math.max(...peaks) / Math.min(...peaks) > 20,
  };
}

/* ---------- 차트 추천과 이유 (FR-003) ---------- */

export type Suggestion = { type: ChartType; rank: number; status: "recommended" | "possible" | "avoid"; reason: string };
export const CHART_NAME: Record<ChartType, string> = { bar: "막대 차트", line: "선 차트", donut: "도넛 차트", table: "표" };

/** 도넛에 맞지 않는 이유. 맞으면 null */
export function donutProblem(m: ChartModel): string | null {
  if (m.xType === "date") return "시간 흐름은 도넛으로 읽기 어려워요";
  if (m.series.length > 1) return "숫자 열이 하나일 때만 비율로 볼 수 있어요";
  const v = m.series[0].values;
  if (v.some((x) => x === null)) return "빈 칸이 있어 전체 비율이 정확하지 않아요";
  if (v.some((x) => x! < 0)) return "음수는 조각 크기로 나타낼 수 없어요";
  if (v.some((x) => x === 0)) return "0인 항목은 조각이 보이지 않아요";
  if (v.length > MAX_SLICES) return `항목이 ${v.length}개라 조각을 구별하기 어려워요`;
  return null;
}

export function rankChartTypes(m: ChartModel): Suggestion[] {
  const n = m.series.length, k = m.labels.length;
  const donut = donutProblem(m);
  const list: [ChartType, Suggestion["status"], string][] = [];
  if (m.xType === "date") {
    if (n + m.hiddenSeries.length > 4) {
      list.push(["bar", "recommended", `숫자 열이 ${n + m.hiddenSeries.length}개라 선이 겹쳐요. 막대로 나눠 보는 편이 나아요`]);
      list.push(["line", "possible", "흐름은 보이지만 선이 많아 서로 겹쳐 보여요"]);
    } else {
      list.push(["line", "recommended", `날짜가 이어지고 숫자 열이 ${n}개라 변화가 잘 보여요`]);
      list.push(["bar", "possible", k > 24 ? "시점이 많아 막대가 가늘어져요" : "시점마다 크기를 비교할 때 좋아요"]);
    }
  } else if (k > 30) {
    list.push(["table", "recommended", `항목이 ${k.toLocaleString("ko-KR")}개라 표로 찾아보는 편이 정확해요`]);
    list.push(["bar", "possible", "항목이 많아 차트가 아주 길어져요"]);
    list.push(["line", "avoid", "항목 사이에 이어지는 순서가 없어요"]);
  } else {
    list.push(["bar", "recommended", n === 1 ? `항목 ${k}개의 크기를 바로 비교할 수 있어요` : `항목마다 숫자 ${n}개를 나란히 비교할 수 있어요`]);
    if (!donut) list.push(["donut", "possible", `항목이 ${k}개라 전체에서 차지하는 비율도 볼 수 있어요`]);
    list.push(["line", "avoid", m.xType === "row" ? "날짜 열이 없어 흐름으로 읽으면 오해할 수 있어요" : "항목 사이에 이어지는 순서가 없어요"]);
  }
  if (!list.some((l) => l[0] === "table")) list.push(["table", "possible", "정확한 숫자를 그대로 보여 줘요"]);
  if (!list.some((l) => l[0] === "donut")) list.push(["donut", "avoid", donut ?? "항목이 많아 조각을 구별하기 어려워요"]);
  const order = { recommended: 0, possible: 1, avoid: 2 };
  return list
    .sort((a, b) => order[a[1]] - order[b[1]])
    .map(([type, status, reason], i) => ({ type, status, reason, rank: i + 1 }));
}

/* ---------- 도넛 조각 묶기 ---------- */
export function donutSlices(m: ChartModel, fold = true): { label: string; value: number; folded: number }[] {
  const items = m.labels
    .map((label, i) => ({ label, value: m.series[0].values[i] ?? 0, folded: 0 }))
    .filter((s) => s.value > 0)
    .sort((a, b) => b.value - a.value);
  // 묶지 않기로 했어도 30개가 넘으면 그릴 수 없으니 묶는다
  if (items.length <= MAX_SLICES || (!fold && items.length <= 30)) return items;
  const rest = items.slice(MAX_SLICES - 1);
  return [...items.slice(0, MAX_SLICES - 1), { label: "기타", value: rest.reduce((a, b) => a + b.value, 0), folded: rest.length }];
}

/* ---------- 숫자 표기 ---------- */
export const fmtFull = (n: number) => n.toLocaleString("ko-KR", { maximumFractionDigits: 4 });
export function fmtShort(n: number): string {
  const a = Math.abs(n);
  const f = (v: number, u: string) => `${v.toLocaleString("ko-KR", { maximumFractionDigits: v < 10 && v > -10 ? 2 : 1 })}${u}`;
  if (a >= 1e12) return f(n / 1e12, "조");
  if (a >= 1e8) return f(n / 1e8, "억");
  if (a >= 1e4) return f(n / 1e4, "만");
  return n.toLocaleString("ko-KR", { maximumFractionDigits: a < 1 ? 3 : 2 });
}

/** 화면 낭독기·대체 텍스트용 한 줄 요약 */
export function summarize(m: ChartModel): string {
  const parts = m.series.map((s) => {
    const v = s.values.map((x, i) => ({ x, i })).filter((o): o is { x: number; i: number } => o.x !== null);
    if (!v.length) return `${s.name}: 값 없음`;
    const hi = v.reduce((a, b) => (b.x > a.x ? b : a)), lo = v.reduce((a, b) => (b.x < a.x ? b : a));
    return `${s.name} 최고 ${m.labels[hi.i]} ${fmtFull(hi.x)}, 최저 ${m.labels[lo.i]} ${fmtFull(lo.x)}`;
  });
  return `${m.xName}별 ${m.labels.length}개 항목. ${parts.join(". ")}`;
}

/* ---------- 세로축 (FR-004) ---------- */

/** 세로축 시작: auto 는 막대 0·선 자동, zero 는 0, 숫자는 직접 정한 값 */
export type AxisStart = "auto" | "zero" | number;

export const seriesRange = (m: ChartModel) => {
  let min = Infinity, max = -Infinity;
  for (const s of m.series) for (const v of s.values) if (v !== null) { if (v < min) min = v; if (v > max) max = v; }
  return max === -Infinity ? null : { min, max };
};

/** 실제로 쓸 축 시작값. null 이면 0(또는 자동)부터. 음수가 있거나 가장 큰 값 이상이면 무시한다 */
export function customStart(m: ChartModel, type: ChartType, start: AxisStart): number | null {
  if (typeof start !== "number" || start <= 0 || (type !== "bar" && type !== "line")) return null;
  const r = seriesRange(m);
  return r && r.min >= 0 && start < r.max ? start : null;
}

/* ---------- 오해 경고와 고치기 (FR-006~008) ---------- */

export type WarnCode = "TRUNCATED_AXIS" | "TOO_MANY_SLICES" | "DONUT_VALUES" | "LINE_CATEGORY";
export type Look = { type: ChartType; axis: AxisStart; fold: boolean };
export type Warning = { code: WarnCode; title: string; detail: string; fixLabel: string; fix: Partial<Look>; visualRatio?: number | null; actualRatio?: number };

const round1 = (n: number) => Number(n.toFixed(1));

/** 막대가 0에서 시작하지 않을 때: 눈에 보이는 배율과 실제 배율, 왜곡 배율 */
export function checkTruncatedAxis(m: ChartModel, look: Look) {
  const start = look.type === "bar" ? customStart(m, look.type, look.axis) : null;
  const r = seriesRange(m);
  if (start === null || !r) return null;
  return {
    start,
    visualRatio: r.min > start ? round1((r.max - start) / (r.min - start)) : null, // null: 가장 작은 막대가 사라짐
    actualRatio: r.min > 0 ? round1(r.max / r.min) : 0,
    distortion: round1(r.max / (r.max - start)),
  };
}

export const checkPieSlices = (m: ChartModel, look: Look) => {
  if (look.type !== "donut" || look.fold) return null;
  const n = m.series[0].values.filter((v) => (v ?? 0) > 0).length;
  return n > MAX_SLICES ? n : null;
};

export function findWarnings(m: ChartModel, look: Look): Warning[] {
  const out: Warning[] = [];
  const axis = checkTruncatedAxis(m, look);
  if (axis) {
    out.push({
      code: "TRUNCATED_AXIS",
      title: `막대가 ${fmtShort(axis.start)}부터 시작해요`,
      detail: axis.visualRatio === null
        ? "가장 작은 막대가 보이지 않아요. 0부터 시작하면 실제 비율대로 보여요."
        : `가장 큰 막대가 가장 작은 막대의 ${axis.visualRatio}배로 보이지만 실제로는 ${axis.actualRatio}배예요.`,
      fixLabel: "0부터로 고치기", fix: { axis: "zero" }, visualRatio: axis.visualRatio, actualRatio: axis.actualRatio,
    });
  }
  const slices = checkPieSlices(m, look);
  if (slices) out.push({ code: "TOO_MANY_SLICES", title: `조각이 ${slices}개예요`, detail: "7개를 넘으면 조각을 구별하기 어려워요. 큰 것 6개만 두고 나머지는 '기타'로 묶을 수 있어요.", fixLabel: "'기타'로 묶기", fix: { fold: true } });
  if (look.type === "donut") {
    const why = donutProblem(m);
    if (why && (slices === null) && m.labels.length <= MAX_SLICES || why && !/^항목이/.test(why))
      out.push({ code: "DONUT_VALUES", title: "도넛에 맞지 않는 표예요", detail: `${why}.`, fixLabel: "막대로 바꾸기", fix: { type: "bar", axis: "auto" } });
  }
  if (look.type === "line" && m.xType !== "date")
    out.push({ code: "LINE_CATEGORY", title: "이어지지 않는 항목을 선으로 이었어요", detail: "선은 시간처럼 순서가 있을 때 써요. 지금은 없는 흐름이 있는 것처럼 보여요.", fixLabel: "막대로 바꾸기", fix: { type: "bar", axis: "auto" } });
  return out;
}

/* ---------- 제목 초안 (FR-005): 표의 숫자만 근거 ---------- */

/** 마지막 글자에 받침이 있는지. ro=true 면 'ㄹ' 받침을 없는 것으로 본다 (으로/로) */
function hasBatchim(word: string, ro = false): boolean {
  const c = word.replace(/[)\]"'’”\s]+$/, "").slice(-1);
  const code = c.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) { const b = (code - 0xac00) % 28; return b !== 0 && !(ro && b === 8); }
  if (/\d/.test(c)) return ro ? "036".includes(c) : "013678".includes(c);
  if (c === "%") return false; // 퍼센트
  if (/[a-z]/i.test(c)) return ro ? /[mnbkpt]/i.test(c) : /[lmnrbkpt]/i.test(c);
  return false;
}
export const josa = (w: string, pair: "은는" | "이가" | "으로로") =>
  w + (pair === "은는" ? (hasBatchim(w) ? "은" : "는") : pair === "이가" ? (hasBatchim(w) ? "이" : "가") : hasBatchim(w, true) ? "으로" : "로");

export function draftTitleFromNumbers(m: ChartModel): string[] {
  const out: string[] = [];
  const pts = (s: Series) => s.values.map((v, i) => ({ v, l: m.labels[i] })).filter((p): p is { v: number; l: string } => p.v !== null);
  if (m.xType === "date") {
    for (const s of m.series.slice(0, 3)) {
      const p = pts(s); if (p.length < 2) continue;
      const a = p[0], b = p[p.length - 1];
      const verb = b.v > a.v ? "늘었다" : b.v < a.v ? "줄었다" : "";
      out.push(verb ? `${josa(s.name, "은는")} ${a.l} ${fmtShort(a.v)}에서 ${b.l} ${josa(fmtShort(b.v), "으로로")} ${verb}` : `${josa(s.name, "은는")} ${a.l}과 ${b.l} 모두 ${fmtShort(a.v)}이다`.replace(/과 /, hasBatchim(a.l) ? "과 " : "와 ").replace(/이다$/, hasBatchim(fmtShort(a.v)) ? "이다" : "다"));
    }
    for (const s of m.series.slice(0, 2)) {
      const p = pts(s); if (p.length < 3) continue;
      const hi = p.reduce((x, y) => (y.v > x.v ? y : x));
      if (p.filter((x) => x.v === hi.v).length === 1) out.push(`${josa(s.name, "은는")} ${hi.l}에 ${josa(fmtShort(hi.v), "으로로")} 가장 많았다`);
    }
  } else {
    for (const s of m.series.slice(0, 2)) {
      const p = pts(s).sort((a, b) => b.v - a.v); if (p.length < 2) continue;
      const pre = m.series.length > 1 ? `${josa(s.name, "은는")} ` : "";
      const hi = p[0], lo = p[p.length - 1];
      if (hi.v > p[1].v) out.push(`${pre}${josa(hi.l, "이가")} ${josa(fmtShort(hi.v), "으로로")} 가장 많다`);
      const total = p.reduce((n, x) => n + x.v, 0);
      if (lo.v > 0 && p.length >= 4 && hi.v > p[1].v) {
        const top = p.slice(0, 2), share = ((top[0].v + top[1].v) / total) * 100;
        const names = `${top[0].l}${hasBatchim(top[0].l) ? "과" : "와"} ${top[1].l}`;
        if (p[1].v > p[2].v) out.push(`${pre}${josa(names, "이가")} 전체의 ${share.toFixed(1)}%를 차지한다`);
      }
      if (lo.v > 0 && hi.v / lo.v >= 1.5 && p[p.length - 2].v > lo.v) out.push(`${pre}${josa(hi.l, "은는")} ${lo.l}의 ${round1(hi.v / lo.v)}배다`);
    }
  }
  return [...new Set(out)].map((t) => (t.length > 80 ? t.slice(0, 79) + "…" : t)).slice(0, 5);
}

const numbersIn = (s: string) => (s.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((x) => String(Number(x.replace(/,/g, ""))));
const GUESS = /(때문|덕분|덕에|탓|원인|영향|전망|예상|예측|것으로 보|기대|추정|아마|듯|효과|계속될|이어질)/;

/** AI가 쓴 제목 검사: 근거 문장에 있는 숫자만 쓰고, 원인·전망이 없어야 통과 */
export function acceptTitle(title: string, facts: string[]): boolean {
  const t = title.trim();
  if (t.length < 4 || t.length > 80 || GUESS.test(t) || /[<>{}\n]/.test(t)) return false;
  const ok = new Set(facts.flatMap(numbersIn));
  return numbersIn(t).every((n) => ok.has(n));
}
