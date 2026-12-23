import test from "node:test";
import assert from "node:assert/strict";
import { parseNumber, parseDate, parseTable, detectColumnTypes, prepareChart, rankChartTypes, donutProblem, donutSlices, fmtShort, type ParsedTable, type Role } from "../lib/core.ts";
import { SAMPLES } from "../lib/samples.ts";

const T = (s: string): ParsedTable => { const r = parseTable(s); if (!r.ok) throw new Error(r.error); return r.table; };
const M = (s: string, o: { dropTotal?: boolean; mergeDuplicates?: boolean; roles?: Role[] } = {}) => {
  const t = T(s);
  return prepareChart(t, { roles: o.roles ?? detectColumnTypes(t).map((c) => c.type), dropTotal: o.dropTotal ?? true, mergeDuplicates: o.mergeDuplicates ?? true })!;
};
const err = (s: string) => { const r = parseTable(s); return r.ok ? "" : r.error; };

test("숫자 읽기", () => {
  const ok: [string, number][] = [["1,200", 1200], ["₩48,200,000", 48200000], ["65만원", 650000], ["1.1억", 110000000], ["(1,200)", -1200], ["△30", -30], ["12.5%", 12.5], ["-3.2", -3.2], ["-$5", -5], ["910명", 910], ["3백만", 3000000], [".5", 0.5]];
  for (const [s, n] of ok) assert.equal(parseNumber(s), n, s);
  for (const s of ["", "-", "N/A", "서울", "12-3", "1,20", "2026-01", "만"]) assert.equal(parseNumber(s), null, s);
});
test("날짜 읽기", () => {
  assert.equal(parseDate("2026-01")!.key, 20260101);
  assert.equal(parseDate("2026.3.9")!.key, 20260309);
  assert.equal(parseDate("2026년 3분기")!.key, 20260701);
  assert.equal(parseDate("Q2 2026")!.key, 20260401);
  assert.equal(parseDate("3월")!.full, false);
  assert.ok(parseDate("Jan"));
  for (const s of ["13월", "2026-15", "서울", "Mary", "1/45", "24.01"]) assert.equal(parseDate(s), null, s);
});
test("구분자·따옴표·빈 열", () => {
  assert.equal(T("a\tb\n1\t2\n3\t4").delimiter, "tab");
  assert.equal(T("이름;값\n가;1,5\n나;2").delimiter, "semicolon");
  const md = T("| 월 | 값 |\n|---|---|\n| 1월 | 3 |\n| 2월 | 4 |");
  assert.deepEqual(md.columns, ["월", "값"]); assert.equal(md.rows.length, 2);
  assert.deepEqual(T('이름,값\n"서울, 강남","1,200"\n"그는 ""좋다""",3').rows, [["서울, 강남", "1,200"], ['그는 "좋다"', "3"]]);
  assert.equal(T("a,b,,\n가,1,,\n나,2,,").columns.length, 2);
  assert.equal(T("\uFEFFa,b\r\n가,1\r\n나,2\r\n").columns[0], "a");
});
test("칸 수가 다른 행을 센다 (따옴표 없는 1,200)", () => {
  assert.equal(T("이름,값\n가,1,200\n나,300").raggedRows, 1);
  assert.equal(T("이름,값\n가,1\n나,3").raggedRows, 0);
});
test("검증 문구", () => {
  assert.match(err("   "), /붙여넣/);
  assert.match(err("이름\n가\n나"), /열이 2개 이상/);
  assert.match(err("이름,값\n가,1"), /2행 이상/);
  assert.match(err("a,b\n" + "가,1\n".repeat(5001)), /5,000행/);
  assert.ok(parseTable("a,b\n" + "가,1\n".repeat(5000)).ok);
});
test("제목 줄이 없으면 이름을 붙이고 첫 행을 살린다", () => {
  const t = T("1,10\n2,20\n3,30"); assert.equal(t.headerGuessed, true); assert.equal(t.rows.length, 3);
});
test("열 종류 90% 기준", () => {
  const t = T("월,값,메모,연도\n" + Array.from({ length: 10 }, (_, i) => `2026-${i + 1},${i === 0 ? "몰라" : i},글${i},${2010 + i}`).join("\n"));
  const c = detectColumnTypes(t);
  assert.deepEqual(c.map((x) => x.type), ["date", "number", "category", "date"]);
  assert.equal(c[1].unreadable, 1);
  assert.equal(detectColumnTypes(T("월,값\n1월,\n2월,-\n3월,5"))[1].missing, 2);
});
test("추천: 날짜+숫자 → 선, 5개부터 막대", () => {
  assert.equal(rankChartTypes(M(SAMPLES[0].text))[0].type, "line");
  assert.equal(rankChartTypes(M("월,a,b,c,d\n1월,1,2,3,4\n2월,1,2,3,4"))[0].type, "line");
  assert.equal(rankChartTypes(M("월,a,b,c,d,e\n1월,1,2,3,4,5\n2월,1,2,3,4,5"))[0].type, "bar");
});
test("추천: 범주+숫자 → 막대, 7개 이하면 도넛 후보", () => {
  const f = (n: number) => rankChartTypes(M("이름,값\n" + Array.from({ length: n }, (_, i) => `항목${i},${i + 1}`).join("\n")));
  assert.equal(f(7)[0].type, "bar");
  assert.equal(f(7).find((s) => s.type === "donut")!.status, "possible");
  assert.equal(f(8).find((s) => s.type === "donut")!.status, "avoid");
  assert.equal(f(31)[0].type, "table");
  for (const s of f(8)) assert.ok(s.reason.length > 5);
  assert.equal(new Set(f(31).map((s) => s.type)).size, 4);
});
test("도넛 부적합: 음수·0·빈 칸", () => {
  assert.match(donutProblem(M("a,b\n가,-1\n나,2"))!, /음수/);
  assert.match(donutProblem(M("a,b\n가,0\n나,2"))!, /0인/);
  assert.match(donutProblem(M("a,b\n가,\n나,2\n다,3"))!, /빈 칸/);
});
test("합계 행 빼기·중복 합치기·날짜 정렬", () => {
  const m = M(SAMPLES[1].text); assert.equal(m.labels.length, 6); assert.deepEqual(m.totalRows, ["합계"]);
  assert.equal(M(SAMPLES[1].text, { dropTotal: false }).labels.length, 7);
  const d = M("지역,값\n서울,1\n부산,2\n서울,3"); assert.deepEqual(d.series[0].values, [4, 2]); assert.equal(d.duplicateLabels, 1);
  assert.equal(M("지역,값\n서울,1\n부산,2\n서울,3", { mergeDuplicates: false }).labels.length, 3);
  const s = M("월,값\n2026-03,3\n2026-01,1\n2026-02,2"); assert.deepEqual(s.series[0].values, [1, 2, 3]); assert.equal(s.sorted, true);
  assert.deepEqual(M("월,값\n11월,1\n12월,2\n1월,3").labels, ["11월", "12월", "1월"]);
});
test("숫자 열이 없으면 null, 크기 차이 알림, 7번째 열은 숨김", () => {
  const t = T("a,b\n가,나\n다,라"); assert.equal(prepareChart(t, { roles: ["category", "category"], dropTotal: true, mergeDuplicates: true }), null);
  assert.equal(M("월,매출,비율\n1월,5000000,3\n2월,6000000,4").scaleGap, true);
  assert.deepEqual(M("월,a,b,c,d,e,f,g\n1월,1,1,1,1,1,1,1\n2월,1,1,1,1,1,1,1").hiddenSeries, ["g"]);
});
test("도넛 묶기·짧은 표기", () => {
  const s = donutSlices(M("이름,값\n" + Array.from({ length: 10 }, (_, i) => `항목${i},${i + 1}`).join("\n")));
  assert.equal(s.length, 7); assert.equal(s[6].label, "기타"); assert.equal(s[6].folded, 4); assert.equal(s.reduce((a, b) => a + b.value, 0), 55);
  assert.equal(fmtShort(48200000), "4,820만"); assert.equal(fmtShort(150000000), "1.5억"); assert.equal(fmtShort(1234), "1,234");
});
