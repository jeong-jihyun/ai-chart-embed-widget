// 한눈(GLANCE) 계산 엔진 — 화면과 무관한 순수 함수만 둔다. (기능정의서 3·4장 규칙)
// 1단계: parseTable, detectColumnTypes, rankChartTypes, prepareChart

export type ColType = "date" | "number" | "category";
export type Role = ColType | "skip";
export const CHART_TYPES = ["bar", "stack", "stack100", "line", "area", "stackarea", "donut", "treemap", "scatter", "hist", "heatmap", "radar", "table"] as const;
export type ChartType = (typeof CHART_TYPES)[number];

export type ParsedTable = {
  columns: string[];
  rows: string[][];
  delimiter: "tab" | "comma" | "semicolon" | "pipe" | "json" | "xml";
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
export const MAX_WIDE = 24; // 히트맵·표에서 쓰는 열 수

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

/* JSON 읽기: 목록, 목록을 감싼 것({"data":[…]}), 열별 목록, 이름-숫자 짝, 한 줄에 하나씩(NDJSON) */

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const cellText = (v: unknown): string =>
  v === null || v === undefined ? "" : typeof v === "object" ? (Array.isArray(v) ? v.map(cellText).join(", ") : JSON.stringify(v)) : String(v).replace(/\s*\n\s*/g, " ").trim();

function flatten(o: Obj, prefix = "", depth = 0, out: Obj = {}): Obj {
  for (const [k, v] of Object.entries(o)) {
    if (isObj(v) && depth < 3) flatten(v, `${prefix}${k}.`, depth + 1, out);
    else out[prefix + k] = v;
  }
  return out;
}
/** 표로 쓸 목록을 찾는다. 여러 개면 가장 긴 것 */
function findList(v: unknown, depth = 0): unknown[] | null {
  if (Array.isArray(v)) return v.some((x) => isObj(x) || Array.isArray(x)) ? v : null;
  if (!isObj(v) || depth > 4) return null;
  return Object.values(v).map((x) => findList(x, depth + 1)).filter((x): x is unknown[] => !!x).sort((a, b) => b.length - a.length)[0] ?? null;
}

/* XML 읽기: 되풀이되는 요소를 행으로 본다. 공공데이터 응답, HTML 표, 엑셀 XML 표도 읽는다 */
const ENTITY: Obj = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const unescape = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (all, e: string) => {
  if (e[0] !== "#") return (ENTITY[e] as string) ?? all;
  const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
  return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : all;
});
const TEXT = "값";

export function parseXml(text: string): Obj | null {
  type Node = { name: string; obj: Obj; text: string };
  const root: Node = { name: "", obj: {}, text: "" }, stack = [root];
  const add = (o: Obj, k: string, v: unknown) => { if (k in o) { if (Array.isArray(o[k])) (o[k] as unknown[]).push(v); else o[k] = [o[k], v]; } else o[k] = v; };
  const re = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<![^>]*>|<\/\s*([^\s>]+)\s*>|<([^\s/>!?]+)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/g;
  let last = 0;
  const close = () => { const n = stack.pop()!, t = n.text.trim(), has = Object.keys(n.obj).length > 0; if (has && t) n.obj[TEXT] = t; add(stack[stack.length - 1].obj, n.name, has ? n.obj : t); };
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const between = text.slice(last, m.index); last = re.lastIndex;
    if (between.includes("<")) return null; // 읽지 못한 태그
    stack[stack.length - 1].text += unescape(between);
    if (m[1] !== undefined) stack[stack.length - 1].text += m[1];
    else if (m[2]) { if (stack.length < 2 || stack[stack.length - 1].name !== m[2].replace(/^.*:/, "")) return null; close(); }
    else if (m[3]) {
      const obj: Obj = {};
      for (const a of m[4].matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) if (!/^xmlns/.test(a[1])) obj[a[1].replace(/^.*:/, "")] = unescape(a[2] ?? a[3]);
      stack.push({ name: m[3].replace(/^.*:/, ""), obj, text: "" });
      if (m[5]) close();
    }
  }
  return stack.length === 1 && Object.keys(root.obj).length && !text.slice(last).trim() ? root.obj : null;
}
/** <tr><td>…, <Row><Cell>… 처럼 칸 이름이 모두 같은 행이면 칸 목록으로 */
function asCells(o: unknown): unknown[] | null {
  if (!isObj(o)) return null;
  const lists = Object.values(o).filter(Array.isArray);
  if (lists.length !== 1 || lists[0].length < 2) return null;
  return lists[0].map((c: unknown) => { let v = c; while (isObj(v)) v = v[TEXT] ?? Object.values(v).find((x) => isObj(x) || Array.isArray(x)) ?? ""; return v; });
}

/** JSON·XML 이 아니면 null */
function dataGrid(text: string): { grid: string[][]; header: boolean; kind: "json" | "xml" } | { error: string } | null {
  if (!/^<[?!\w]/.test(text)) { const j = jsonGrid(text); return j && ("error" in j ? j : { ...j, kind: "json" }); }
  const data = parseXml(text.replace(/<\/?(?:thead|tbody|tfoot)(?:\s[^>]*)?>/gi, "")); // HTML 표의 제목 줄과 본문을 한 목록으로
  if (!data) return { error: "XML 형식이 맞지 않아요. 열고 닫는 태그의 짝이 맞는지 확인해 주세요" };
  const list = findList(data);
  if (!list) return { error: "XML에서 표로 만들 목록을 찾지 못했어요. 같은 이름의 요소가 되풀이되면 행으로 읽어요" };
  const cells = list.map(asCells);
  if (cells.every((c): c is unknown[] => !!c)) return { header: false, kind: "xml", grid: cells.map((r) => r.map(cellText)) };
  return { ...objectGrid(list), kind: "xml" };
}
function objectGrid(list: unknown[]): { grid: string[][]; header: boolean } {
  const rows = list.filter(isObj).map((o) => flatten(o));
  const keys = [...new Set(rows.flatMap((o) => Object.keys(o)))];
  return { header: true, grid: [keys, ...rows.map((o) => keys.map((k) => cellText(o[k])))] };
}

/** JSON 이 아니면 null */
function jsonGrid(text: string): { grid: string[][]; header: boolean } | { error: string } | null {
  if (!/^(\[\s*[[{\]"\d-]|\{\s*["}])/.test(text)) return null;
  let data: unknown;
  try { data = JSON.parse(text); } catch {
    const lines = text.split("\n").map((l) => l.trim().replace(/,$/, "")).filter(Boolean);
    try { data = lines.length > 1 ? lines.map((l) => JSON.parse(l)) : undefined; } catch { data = undefined; }
    if (data === undefined) return { error: "JSON 형식이 맞지 않아요. 괄호나 쉼표, 따옴표가 빠지지 않았는지 확인해 주세요" };
  }
  const list = findList(data);
  if (!list) {
    if (isObj(data)) {
      const cols = Object.entries(data).filter((e): e is [string, unknown[]] => Array.isArray(e[1]) && e[1].length > 1);
      if (cols.length > 1) return { header: true, grid: [cols.map((c) => c[0]), ...Array.from({ length: Math.max(...cols.map((c) => c[1].length)) }, (_, i) => cols.map((c) => cellText(c[1][i])))] };
      const inner = Object.values(data).filter(isObj), pairs = Object.entries(inner.length === 1 && Object.keys(data).length <= 3 ? inner[0] : data).filter(([, v]) => typeof v !== "object" || v === null);
      if (pairs.length > 1) return { header: true, grid: [["항목", "값"], ...pairs.map(([k, v]) => [k, cellText(v)])] };
    }
    return { error: "JSON에서 표로 만들 목록을 찾지 못했어요. [{\"월\": \"1월\", \"매출\": 100}, …] 모양이면 읽을 수 있어요" };
  }
  if (list.every(Array.isArray)) return { header: false, grid: (list as unknown[][]).map((r) => r.map(cellText)) };
  return objectGrid(list);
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
  if (!text.trim()) return { ok: false, error: "표를 붙여넣거나 파일을 골라 주세요" };
  const json = dataGrid(text.trim());
  if (json && "error" in json) return { ok: false, error: json.error };
  const delimiter = json ? json.kind : pickDelimiter(text);
  let grid = json ? json.grid : splitDelimited(text, { tab: "\t", comma: ",", semicolon: ";", pipe: "|", json: "", xml: "" }[delimiter]);
  if (!grid.length) return { ok: false, error: "제목 줄을 빼고 2행 이상 필요해요" };
  if (delimiter === "pipe") {
    grid = grid
      .map((r) => { const a = [...r]; if (a[0] === "") a.shift(); if (a[a.length - 1] === "") a.pop(); return a; })
      .filter((r) => !r.every((x) => /^:?-{2,}:?$/.test(x)));
  }
  // 오른쪽 끝이 통째로 빈 열은 버린다 (엑셀에서 넓게 복사한 경우)
  let width = grid.reduce((n, r) => Math.max(n, r.length), 0);
  while (width > 1 && grid.every((r) => !r[width - 1])) width--;
  if (width < 2) return { ok: false, error: "열이 2개 이상인 표를 붙여넣어 주세요" };

  const first = grid[0];
  const headerGuessed = !json?.header && first.filter(Boolean).length >= 2 && first.filter(Boolean).every((x) => parseNumber(x) !== null && !isYear(x));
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

export type PrepareOptions = { roles: Role[]; dropTotal: boolean; mergeDuplicates: boolean; split?: boolean };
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
  wide: Series[]; // 히트맵·표용 전체 열 (최대 24개)
  splitBy: string | null; // 이 열의 값마다 나눠 그릴 수 있음
  split: boolean; // 실제로 나눠 그렸는지
};

const TOTAL = /^(합계|총계|소계|총합|총합계|전체|계|total|grand total|sum)$/i;

export function prepareChart(table: ParsedTable, opt: PrepareOptions): ChartModel | null {
  const idx = (t: Role) => opt.roles.map((r, i) => (r === t ? i : -1)).filter((i) => i >= 0);
  const nums = idx("number");
  if (!nums.length) return null;
  const cats = idx("category"), dateCol = idx("date")[0];
  const x = dateCol ?? cats[0];
  const xType: ChartModel["xType"] = dateCol !== undefined ? "date" : x !== undefined ? "category" : "row";
  let rows = table.rows.map((r, i) => ({
    label: x === undefined ? `${i + 1}행` : r[x] || "(이름 없음)",
    raw: r,
    values: nums.map((c) => parseNumber(r[c])),
  }));
  const totals = x === undefined ? [] : rows.filter((r) => TOTAL.test(r.label.replace(/\s/g, "")) || TOTAL.test(r.label));
  if (opt.dropTotal && totals.length && rows.length - totals.length >= 1) rows = rows.filter((r) => !totals.includes(r));

  const count = new Map<string, number>();
  rows.forEach((r) => count.set(r.label, (count.get(r.label) ?? 0) + 1));
  const duplicateLabels = x === undefined ? 0 : [...count.values()].filter((n) => n > 1).length;

  // 같은 이름이 되풀이되고 항목 열이 하나 더 있으면 그 열의 값마다 나눠 그릴 수 있다 (날짜·지역·주문 → 지역별 주문)
  const keyCol = dateCol !== undefined ? cats[0] : cats[1];
  const keys = keyCol === undefined || !duplicateLabels ? [] : [...new Set(rows.map((r) => r.raw[keyCol] || "(이름 없음)"))];
  const splitBy = keys.length >= 2 && keys.length <= MAX_WIDE ? table.columns[keyCol] : null;
  const split = !!splitBy && !!opt.split;
  const plus = (a: number | null, b: number | null) => (a === null ? b : b === null ? a : a + b);
  let names = nums.map((c) => table.columns[c]);
  if (split) {
    names = keys;
    const m = new Map<string, (number | null)[]>();
    rows.forEach((r) => {
      if (!m.has(r.label)) m.set(r.label, keys.map(() => null));
      const v = m.get(r.label)!, k = keys.indexOf(r.raw[keyCol] || "(이름 없음)");
      v[k] = plus(v[k], r.values[0]);
    });
    rows = [...m].map(([label, values]) => ({ label, raw: [], values }));
  } else if (opt.mergeDuplicates && duplicateLabels) {
    const m = new Map<string, (number | null)[]>();
    rows.forEach((r) => { const p = m.get(r.label); m.set(r.label, p ? p.map((v, i) => plus(v, r.values[i])) : [...r.values]); });
    rows = [...m].map(([label, values]) => ({ label, raw: [], values }));
  }
  rows.forEach((r) => { r.values = r.values.map((v) => (v === null ? null : Number(v.toPrecision(15)))); });

  let sorted = false;
  if (xType === "date") {
    const ks = rows.map((r) => (isYear(r.label) ? { key: +r.label * 10000, full: true } : parseDate(r.label)));
    if (ks.every((k) => k?.full) && ks.some((k, i) => i > 0 && k!.key < ks[i - 1]!.key)) {
      rows = rows.map((r, i) => ({ r, k: ks[i]!.key })).sort((p, q) => p.k - q.k).map((o) => o.r);
      sorted = true;
    }
  }
  const all: Series[] = names.map((name, i) => ({ name, values: rows.map((r) => r.values[i]) }));
  const series = all.slice(0, MAX_SERIES);
  const peaks = series.map((s) => s.values.reduce<number>((n, v) => Math.max(n, Math.abs(v ?? 0)), 0)).filter((p) => p > 0);
  return {
    xName: x === undefined ? "행" : table.columns[x],
    xType, labels: rows.map((r) => r.label), series,
    hiddenSeries: all.slice(MAX_SERIES).map((s) => s.name),
    totalRows: totals.map((t) => t.label), duplicateLabels, sorted,
    missingCells: series.reduce((n, s) => n + s.values.filter((v) => v === null).length, 0),
    scaleGap: peaks.length > 1 && Math.max(...peaks) / Math.min(...peaks) > 20,
    wide: all.slice(0, MAX_WIDE), splitBy, split,
  };
}

/* ---------- 차트 추천과 이유 (FR-003) ---------- */

export type Suggestion = { type: ChartType; rank: number; status: "recommended" | "possible" | "avoid"; reason: string };
export const CHART_NAME: Record<ChartType, string> = {
  bar: "막대 차트", stack: "누적 막대", stack100: "100% 막대", line: "선 차트", area: "영역 차트", stackarea: "누적 영역", donut: "도넛 차트",
  treemap: "트리맵", scatter: "산점도", hist: "히스토그램", heatmap: "히트맵", radar: "방사형", table: "표",
};
/** 산점도·히스토그램은 합치거나 나누기 전의 행을 그대로 쓴다 */
export const usesRaw = (t: ChartType) => t === "scatter" || t === "hist";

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

const pairs = (m: ChartModel) => (m.series.length < 2 ? 0 : m.series[0].values.filter((v, i) => v !== null && m.series[1].values[i] !== null).length);

/** 이 차트에 맞지 않는 이유. hard 면 아예 그릴 수 없다 */
export function fitProblem(m: ChartModel, type: ChartType, raw: ChartModel = m): { hard: boolean; reason: string } | null {
  const soft = (reason: string) => ({ hard: false, reason }), hard = (reason: string) => ({ hard: true, reason });
  const n = m.series.length, k = m.labels.length;
  const negative = m.series.some((s) => s.values.some((v) => v !== null && v < 0));
  switch (type) {
    case "bar": case "table": return null;
    case "line": return m.xType === "date" ? null : soft(m.xType === "row" ? "날짜 열이 없어 흐름으로 읽으면 오해할 수 있어요" : "항목 사이에 이어지는 순서가 없어요");
    case "donut": { const why = donutProblem(m); return why ? soft(why) : null; }
    case "stack": case "stack100":
      if (n < 2) return hard("쌓을 숫자 열이 2개 이상 있어야 해요");
      if (negative) return hard("음수는 쌓아서 나타낼 수 없어요");
      if (m.scaleGap) return soft("숫자 크기가 많이 다른 열이라 더해도 뜻이 없을 수 있어요");
      return m.missingCells ? soft("빈 칸이 있어 합계가 실제보다 작아 보여요") : null;
    case "area":
      if (negative) return hard("음수가 있으면 영역으로 나타내기 어려워요");
      if (m.xType !== "date") return soft("시간 흐름이 있을 때 쓰는 차트예요");
      return n > 2 ? soft("열이 3개 이상이면 뒤쪽 영역이 가려져요") : null;
    case "stackarea":
      if (n < 2) return hard("쌓을 숫자 열이 2개 이상 있어야 해요");
      if (negative) return hard("음수는 쌓아서 나타낼 수 없어요");
      if (m.xType !== "date") return soft("시간 흐름이 있을 때 쓰는 차트예요");
      if (m.scaleGap) return soft("숫자 크기가 많이 다른 열이라 더해도 뜻이 없을 수 있어요");
      return m.missingCells ? soft("빈 칸이 있어 합계가 실제보다 작아 보여요") : null;
    case "treemap": {
      if (!m.series[0].values.some((v) => (v ?? 0) > 0)) return hard("0보다 큰 숫자가 있어야 해요");
      if (negative) return hard("음수는 넓이로 나타낼 수 없어요");
      if (m.xType === "date") return soft("시간 흐름은 넓이로 읽기 어려워요");
      if (n > 1) return soft("숫자 열이 하나일 때만 비율로 볼 수 있어요");
      return k > 30 ? soft("항목이 30개를 넘어 작은 것은 '기타'로 묶여요") : k < 4 ? soft("항목이 적으면 막대가 더 정확해요") : null;
    }
    case "scatter": {
      const p = pairs(raw);
      if (raw.series.length < 2) return hard("숫자 열이 2개 이상 있어야 해요");
      if (p < 2) return hard("두 숫자가 모두 있는 행이 2개 이상 있어야 해요");
      return p < 8 ? soft(`점이 ${p}개뿐이라 관계를 말하기 어려워요`) : null;
    }
    case "hist": {
      const c = raw.series[0].values.filter((v) => v !== null).length;
      return c < 5 ? hard("숫자가 5개 이상 있어야 해요") : c < 20 ? soft(`숫자가 ${c}개뿐이라 퍼진 모양을 말하기 어려워요`) : null;
    }
    case "heatmap":
      if (m.wide.length < 2) return hard("숫자 열이 2개 이상 있어야 해요");
      if (k > 60) return hard("행이 60개를 넘으면 칸이 너무 많아요");
      return !m.split && m.scaleGap ? soft("숫자 크기가 많이 다른 열이라 색으로 비교하기 어려워요") : k * m.wide.length < 9 ? soft("칸이 적으면 표나 막대가 더 정확해요") : null;
    case "radar":
      if (negative) return hard("음수는 방사형으로 나타낼 수 없어요");
      if (k < 3) return hard("항목이 3개 이상 있어야 해요");
      if (k > 10) return hard("항목이 10개를 넘으면 읽을 수 없어요");
      if (m.xType === "date") return soft("시간 흐름은 선으로 보는 편이 나아요");
      if (m.scaleGap) return soft("숫자 크기가 많이 다른 열이라 한 축에 놓기 어려워요");
      return n > 3 ? soft("열이 4개 이상이면 서로 겹쳐 읽기 어려워요") : null;
  }
}

export function rankChartTypes(m: ChartModel, raw: ChartModel = m): Suggestion[] {
  const n = m.series.length, k = m.labels.length, columns = n + m.hiddenSeries.length;
  const why: Partial<Record<ChartType, string>> = {
    bar: m.xType === "date" ? (k > 24 ? "시점이 많아 막대가 가늘어져요" : "시점마다 크기를 비교할 때 좋아요") : n === 1 ? `항목 ${k}개의 크기를 바로 비교할 수 있어요` : `항목마다 숫자 ${n}개를 나란히 비교할 수 있어요`,
    line: n > 4 ? "흐름은 보이지만 선이 많아 서로 겹쳐 보여요" : `날짜가 이어지고 숫자 열이 ${n}개라 변화가 잘 보여요`,
    stack: "합계와 그 안의 구성을 함께 볼 수 있어요", stack100: "크기는 빼고 구성 비율만 비교할 때 좋아요",
    area: "양이 늘고 주는 모습을 면으로 강조해요", stackarea: "전체 흐름과 그 안의 구성을 함께 볼 수 있어요",
    donut: `항목이 ${k}개라 전체에서 차지하는 비율도 볼 수 있어요`, treemap: `항목 ${k}개의 비율을 넓이로 한눈에 볼 수 있어요`,
    scatter: raw.series.length > 1 ? `${raw.series[0].name}와 ${raw.series[1].name}의 관계를 점으로 볼 수 있어요`.replace(/^(.+?)와 /, (_, a: string) => `${a}${hasBatchim(a) ? "과" : "와"} `) : "",
    hist: `${raw.series[0].name} 값이 어디에 몰려 있는지 볼 수 있어요`,
    heatmap: "칸마다 색 진하기로 높고 낮은 곳을 찾을 수 있어요", radar: `항목 ${k}개의 균형을 한 모양으로 볼 수 있어요`,
    table: "정확한 숫자를 그대로 보여 줘요",
  };
  let best: ChartType = "bar";
  if (m.split && m.wide.length > MAX_SERIES && !fitProblem(m, "heatmap", raw)) { best = "heatmap"; why.heatmap = `'${m.splitBy}'이 ${m.wide.length}가지라 색으로 보는 편이 한눈에 들어와요`.replace(/'이 /, hasBatchim(m.splitBy!) ? "'이 " : "'가 "); }
  else if (m.xType === "date") {
    best = columns > 4 ? "bar" : "line";
    if (best === "bar") why.bar = `숫자 열이 ${columns}개라 선이 겹쳐요. 막대로 나눠 보는 편이 나아요`;
  } else if (m.xType === "row" && !fitProblem(m, "scatter", raw)) best = "scatter";
  else if (m.xType === "row" && !fitProblem(m, "hist", raw)) best = "hist";
  else if (k > 30) { best = "table"; why.table = `항목이 ${k.toLocaleString("ko-KR")}개라 표로 찾아보는 편이 정확해요`; why.bar = "항목이 많아 차트가 아주 길어져요"; }
  const order = { recommended: 0, possible: 1, avoid: 2 };
  return CHART_TYPES
    .map((type) => {
      const p = type === best ? null : fitProblem(m, type, raw);
      return { type, status: type === best ? "recommended" as const : p ? "avoid" as const : "possible" as const, reason: p?.reason ?? why[type]! };
    })
    .sort((a, b) => order[a.status] - order[b.status])
    .map((s, i) => ({ ...s, rank: i + 1 }));
}

/* ---------- 새 차트 계산: 히스토그램 구간, 트리맵 배치 ---------- */

export function histBins(values: (number | null)[]): { from: number; to: number; count: number }[] {
  const v = values.filter((x): x is number => x !== null);
  if (!v.length) return [];
  const min = v.reduce((a, b) => Math.min(a, b)), max = v.reduce((a, b) => Math.max(a, b));
  if (min === max) return [{ from: min, to: max, count: v.length }];
  const raw = (max - min) / Math.min(14, Math.max(5, Math.ceil(Math.log2(v.length) + 1)));
  const p = 10 ** Math.floor(Math.log10(raw)), f = raw / p, step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
  const clean = (x: number) => Number(x.toPrecision(12));
  const lo = Math.floor(min / step + 1e-9), n = Math.max(1, Math.floor(max / step + 1e-9) - lo + 1);
  const bins = Array.from({ length: n }, (_, i) => ({ from: clean((lo + i) * step), to: clean((lo + i + 1) * step), count: 0 }));
  for (const x of v) bins[Math.min(n - 1, Math.max(0, Math.floor(x / step + 1e-9) - lo))].count++;
  return bins;
}

export type Tile = { label: string; value: number; folded: number; x: number; y: number; w: number; h: number };
/** 넓이가 값에 비례하는 네모 배치 (squarified) */
export function treemapTiles(m: ChartModel, W: number, H: number): Tile[] {
  let items = m.labels.map((label, i) => ({ label, value: m.series[0].values[i] ?? 0, folded: 0 })).filter((s) => s.value > 0).sort((a, b) => b.value - a.value);
  if (items.length > 30) { const rest = items.slice(29); items = [...items.slice(0, 29), { label: "기타", value: rest.reduce((a, b) => a + b.value, 0), folded: rest.length }]; }
  const total = items.reduce((a, b) => a + b.value, 0), out: Tile[] = [];
  let x = 0, y = 0, w = W, h = H, i = 0;
  const area = (v: number) => (v / total) * W * H;
  const worst = (row: number[], side: number) => { const s = row.reduce((a, b) => a + b, 0); return Math.max((side * side * Math.max(...row)) / (s * s), (s * s) / (side * side * Math.min(...row))); };
  while (i < items.length) {
    const side = Math.min(w, h), row = [area(items[i].value)];
    let j = i + 1;
    while (j < items.length && worst([...row, area(items[j].value)], side) <= worst(row, side)) row.push(area(items[j++].value));
    const thick = row.reduce((a, b) => a + b, 0) / side;
    let at = 0;
    row.forEach((a, r) => { const len = a / thick; out.push(w >= h ? { ...items[i + r], x, y: y + at, w: thick, h: len } : { ...items[i + r], x: x + at, y, w: len, h: thick }); at += len; });
    if (w >= h) { x += thick; w -= thick; } else { y += thick; h -= thick; }
    i = j;
  }
  return out;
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

export type WarnCode = "TRUNCATED_AXIS" | "TOO_MANY_SLICES" | "DONUT_VALUES" | "LINE_CATEGORY" | "BAD_FIT";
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

export function findWarnings(m: ChartModel, look: Look, raw: ChartModel = m): Warning[] {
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
  if (!["bar", "line", "donut", "table"].includes(look.type)) {
    const p = fitProblem(m, look.type, raw), best = rankChartTypes(m, raw)[0].type;
    if (p) out.push({ code: "BAD_FIT", title: `${CHART_NAME[look.type]}에 맞지 않는 표예요`, detail: `${p.reason}.`, fixLabel: `${josa(CHART_NAME[best], "으로로")} 바꾸기`, fix: { type: best, axis: "auto" } });
  }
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

// 숫자가 무엇의 숫자인지 바꿔 버리는 말. 표(열 이름·근거)에 없는데 제목에 나오면 지어낸 것으로 본다
const MEANING = /인구|인원|주민|가구|세대|학생|직원|환자|고객|회원|가입자|이용자|사용자|방문자|방문객|관객|매출|매상|수익|이익|이윤|손실|수입|소득|연봉|급여|비용|지출|예산|가격|금액|판매|주문|거래|생산|수출|점유율|면적|거리|무게|온도|강수|사망|출생|득표|투표|점수|성적|조회|구독/g;
const COUNTER = /\d\s*(?:천|만|억|조)?\s*(명|원|달러|엔|유로|건|회|대|톤|kg|km|㎡|평|가구|점|시간|분|초|개)/g;

/** AI가 쓴 제목 검사: 근거에 있는 숫자·뜻·단위만 쓰고, 원인·전망이 없어야 통과. about 은 '지역별 매출'처럼 무엇의 숫자인지 적은 말 */
export function acceptTitle(title: string, facts: string[], about = ""): boolean {
  const t = title.trim();
  if (t.length < 4 || t.length > 80 || GUESS.test(t) || /[<>{}\n]/.test(t)) return false;
  const known = [about, ...facts].join(" ");
  if ((t.match(MEANING) ?? []).some((w) => !known.includes(w))) return false;
  if ([...t.matchAll(COUNTER)].some((u) => ![...known.matchAll(COUNTER)].some((k) => k[1] === u[1]) && !known.includes(`(${u[1]})`))) return false;
  const ok = new Set(facts.flatMap(numbersIn));
  return numbersIn(t).every((n) => ok.has(n));
}
