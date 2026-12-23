import { readXlsx, type Sheet } from "./xlsx.ts";

export const FILE_TYPES = ".xlsx,.xlsm,.csv,.tsv,.txt,.json,.ndjson,.xml,text/csv,application/json,text/xml,application/xml";

/** 고른 파일을 표 글자로 바꾼다. 못 읽으면 사용자에게 보여 줄 말을 돌려준다. */
export async function readTableFile(f: File): Promise<{ text: string; name: string; sheets: Sheet[] } | { error: string }> {
  if (/\.(numbers|ods|pdf|hwpx?)$/i.test(f.name)) return { error: "이 파일은 열어서 표를 복사해 붙여넣어 주세요" };
  if (f.size > 3_000_000) return { error: "3MB보다 작은 파일을 골라 주세요" };
  const buf = await f.arrayBuffer(), name = f.name.replace(/\.[^.]+$/, "").replace(/_/g, " ").slice(0, 80);
  if (/\.xls[xm]?$/i.test(f.name)) {
    try { const sheets = await readXlsx(buf); return { text: sheets[0].text, name, sheets: sheets.length > 1 ? sheets : [] }; }
    catch (e) { return { error: e instanceof Error && /[가-힣]/.test(e.message) ? e.message : "엑셀 파일을 읽지 못했어요. 표를 복사해 붙여넣어 주세요" }; }
  }
  let text: string;
  try { text = new TextDecoder("utf-8", { fatal: true }).decode(buf); } catch { text = new TextDecoder("euc-kr").decode(buf); } // 엑셀 한글 CSV
  return { text, name, sheets: [] };
}
