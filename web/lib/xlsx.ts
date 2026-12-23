// 엑셀(.xlsx) 읽기. 외부 프로그램 없이 압축을 풀고 시트의 글자와 숫자만 꺼낸다. 계산식은 저장된 결과값을 쓴다.
import { parseXml } from "./core.ts";

type O = Record<string, unknown>;
export type Sheet = { name: string; rows: number; text: string };
const LIMIT = 60_000_000;
const arr = (v: unknown): O[] => (v === undefined || v === "" ? [] : Array.isArray(v) ? v : [v]) as O[];
const obj = (v: unknown): O => (typeof v === "object" && v !== null ? v : {}) as O;

async function unzip(buf: ArrayBuffer): Promise<(name: string) => Promise<string | null>> {
  const d = new DataView(buf), u8 = new Uint8Array(buf);
  let e = buf.byteLength - 22;
  while (e >= 0 && e > buf.byteLength - 66_000 && d.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0 || d.getUint32(e, true) !== 0x06054b50) throw new Error("엑셀 파일을 읽지 못했어요. 파일이 깨지지 않았는지 확인해 주세요");
  const files = new Map<string, { at: number; size: number; full: number; how: number }>();
  let p = d.getUint32(e + 16, true);
  for (let i = d.getUint16(e + 10, true); i > 0 && d.getUint32(p, true) === 0x02014b50; i--) {
    const n = d.getUint16(p + 28, true);
    files.set(new TextDecoder().decode(u8.subarray(p + 46, p + 46 + n)).replace(/^\//, ""), { how: d.getUint16(p + 10, true), size: d.getUint32(p + 20, true), full: d.getUint32(p + 24, true), at: d.getUint32(p + 42, true) });
    p += 46 + n + d.getUint16(p + 30, true) + d.getUint16(p + 32, true);
  }
  return async (name) => {
    const f = files.get(name);
    if (!f) return null;
    if (f.full > LIMIT) throw new Error("시트가 너무 커요. 필요한 부분만 복사해 붙여넣어 주세요");
    const start = f.at + 30 + d.getUint16(f.at + 26, true) + d.getUint16(f.at + 28, true), data = u8.slice(start, start + f.size);
    if (f.how === 0) return new TextDecoder().decode(data);
    return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
  };
}

const plain = (v: unknown): string => {
  if (typeof v !== "object" || v === null) return String(v ?? "");
  const o = v as O;
  if (o.t !== undefined) return arr(o.t).map(plain).join("");
  if (o.r !== undefined) return arr(o.r).map(plain).join("");
  return String(o["값"] ?? "");
};
const colOf = (ref: string) => [...ref.replace(/\d+$/, "")].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

/** 엑셀 날짜 번호 → 글자. 하루 단위까지만 쓴다 */
function serial(n: number, y1904: boolean, monthOnly: boolean): string {
  const s = new Date(Math.round((n + (y1904 ? 1462 : 0) - 25569) * 86400_000)).toISOString();
  return monthOnly ? s.slice(0, 7) : s.slice(0, 10);
}

export async function readXlsx(buf: ArrayBuffer): Promise<Sheet[]> {
  const head = new Uint8Array(buf.slice(0, 4));
  if (head[0] === 0xd0 && head[1] === 0xcf) throw new Error("옛 엑셀(.xls)이나 암호가 걸린 파일은 열 수 없어요. .xlsx로 다시 저장해 주세요");
  const read = await unzip(buf), xml = async (n: string) => { const t = await read(n); return t === null ? null : obj(parseXml(t.replace(/^\uFEFF/, ""))); };
  const book = obj((await xml("xl/workbook.xml"))?.workbook);
  if (!Object.keys(book).length) throw new Error("엑셀 파일을 읽지 못했어요. .xlsx 파일인지 확인해 주세요");
  const rels = new Map(arr(obj((await xml("xl/_rels/workbook.xml.rels"))?.Relationships).Relationship).map((r) => [String(r.Id), String(r.Target).replace(/^\/?(xl\/)?/, "xl/")]));
  const strings = arr(obj((await xml("xl/sharedStrings.xml"))?.sst).si).map(plain);
  const styles = obj((await xml("xl/styles.xml"))?.styleSheet);
  const custom = new Map(arr(obj(styles.numFmts).numFmt).map((f) => [String(f.numFmtId), String(f.formatCode)]));
  // 셀 서식 → 날짜인지, 퍼센트인지
  const kinds = arr(obj(styles.cellXfs).xf).map((x) => {
    const id = Number(x.numFmtId ?? 0), code = (custom.get(String(id)) ?? "").replace(/"[^"]*"|\[[^\]]*\]|\\./g, "");
    if (id === 9 || id === 10 || /%/.test(code)) return "percent";
    if (id === 17 || (/y/i.test(code) && /m/i.test(code) && !/d/i.test(code))) return "month";
    if ((id >= 14 && id <= 16) || id === 22 || (id >= 27 && id <= 31) || id === 36 || (id >= 50 && id <= 58) || /[yd]/i.test(code)) return "date";
    return "";
  });
  const y1904 = ["1", "true"].includes(String(obj(book.workbookPr).date1904));

  const out: Sheet[] = [];
  for (const s of arr(obj(book.sheets).sheet)) {
    if (s.state === "hidden" || s.state === "veryHidden") continue;
    const path = rels.get(String(s.id));
    if (!path || !path.includes("worksheets/")) continue;
    const data = obj(obj((await xml(path))?.worksheet).sheetData);
    let grid = arr(data.row).map((row) => {
      const line: string[] = [];
      arr(row.c).forEach((c, i) => {
        const v = c.v === undefined ? "" : plain(c.v), t = String(c.t ?? ""), kind = kinds[Number(c.s ?? 0)] ?? "";
        let text = v;
        if (t === "s") text = strings[Number(v)] ?? "";
        else if (t === "inlineStr") text = plain(c.is);
        else if (t === "b") text = v === "1" ? "예" : "아니요";
        else if (!t || t === "n") {
          const n = Number(v);
          if (v !== "" && kind && Number.isFinite(n)) text = kind === "percent" ? `${Number((n * 100).toPrecision(12))}%` : n >= 1 ? serial(n, y1904, kind === "month") : v;
          else if (v !== "" && Number.isFinite(n)) text = String(Number(n.toPrecision(15)));
        }
        line[c.r ? colOf(String(c.r)) : i] = text.replace(/\s+/g, " ").trim();
      });
      return Array.from(line, (x) => x ?? "");
    }).filter((r) => r.some(Boolean));
    // 표 위에 적힌 제목 줄(한 칸만 찬 줄)은 건너뛴다
    const first = grid.findIndex((r) => r.filter(Boolean).length >= 2);
    if (first < 0) continue;
    grid = grid.slice(first);
    const skip = grid.reduce((n, r) => { const i = r.findIndex(Boolean); return Math.min(n, i < 0 ? n : i); }, Infinity);
    const q = (x: string) => (/^"|\t/.test(x) ? `"${x.replace(/"/g, '""')}"` : x);
    out.push({ name: String(s.name), rows: grid.length - 1, text: grid.map((r) => r.slice(skip).map(q).join("\t")).join("\n") });
  }
  if (!out.length) throw new Error("이 엑셀 파일에서 표를 찾지 못했어요");
  return out;
}
