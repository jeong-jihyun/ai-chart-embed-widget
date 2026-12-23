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
  assert.equal(new Set(f(31).map((s) => s.type)).size, 13);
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

import { findWarnings, checkTruncatedAxis, customStart, draftTitleFromNumbers, josa, acceptTitle, type Look } from "../lib/core.ts";
const Q = "분기,매출\n1분기,3100\n2분기,3400\n3분기,3300\n4분기,3250";
const look = (o: Partial<Look> = {}): Look => ({ type: "bar", axis: "auto", fold: false, ...o });
const codes = (m: ReturnType<typeof M>, o: Partial<Look>) => findWarnings(m, look(o)).map((w) => w.code);

test("축이 잘린 막대: 보이는 4배, 실제 1.1배", () => {
  const r = checkTruncatedAxis(M(Q), look({ axis: 3000 }))!;
  assert.equal(r.visualRatio, 4); assert.equal(r.actualRatio, 1.1); assert.equal(r.distortion, 8.5);
  assert.deepEqual(codes(M(Q), { axis: 3000 }), ["TRUNCATED_AXIS"]);
  assert.deepEqual(codes(M(Q), { axis: "zero" }), []);
  assert.deepEqual(codes(M(Q), { type: "line", axis: 3000 }), []);
  assert.equal(checkTruncatedAxis(M(Q), look({ axis: 3100 }))!.visualRatio, null);
  assert.equal(customStart(M(Q), "bar", 9999), null);
  assert.equal(customStart(M("a,b\n가,-1\n나,5"), "bar", 2), null);
});
test("도넛 경고와 한 번에 고치기", () => {
  const ten = M("이름,값\n" + Array.from({ length: 10 }, (_, i) => `항목${i},${i + 1}`).join("\n"));
  const w = findWarnings(ten, look({ type: "donut" }));
  assert.deepEqual(w.map((x) => x.code), ["TOO_MANY_SLICES"]);
  assert.deepEqual(codes(ten, { type: "donut", ...w[0].fix }), []);
  assert.equal(donutSlices(ten, false).length, 10);
  assert.deepEqual(codes(M("a,b\n가,-1\n나,2"), { type: "donut" }), ["DONUT_VALUES"]);
  assert.deepEqual(codes(M(SAMPLES[2].text), { type: "donut" }), []);
  assert.deepEqual(codes(M(SAMPLES[1].text), { type: "line" }), ["LINE_CATEGORY"]);
});
test("조사", () => {
  assert.equal(josa("서울", "이가"), "서울이"); assert.equal(josa("경기", "은는"), "경기는");
  assert.equal(josa("910", "으로로"), "910으로"); assert.equal(josa("51", "으로로"), "51로"); assert.equal(josa("4,820만", "으로로"), "4,820만으로"); assert.equal(josa("서울", "으로로"), "서울로");
});
test("제목 초안은 표 숫자만", () => {
  assert.deepEqual(draftTitleFromNumbers(M(SAMPLES[0].text)).slice(0, 2), ["신규 가입은 2026-01 320에서 2026-12 910으로 늘었다", "탈퇴는 2026-01 84에서 2026-12 51로 줄었다"]);
  const c = draftTitleFromNumbers(M(SAMPLES[1].text));
  assert.deepEqual(c, ["서울이 4,820만으로 가장 많다", "서울과 경기가 전체의 60.6%를 차지한다", "서울은 광주의 5배다"]);
  assert.equal(draftTitleFromNumbers(M("이름,값\n가,3\n나,3")).length, 0);
});
test("AI 제목 검사: 없는 숫자·원인·전망은 버린다", () => {
  const f = draftTitleFromNumbers(M(SAMPLES[0].text));
  assert.ok(acceptTitle("신규 가입, 320에서 910으로", f));
  assert.ok(!acceptTitle("신규 가입, 320명에서 910명으로", f), "표에 없는 단위");
  assert.ok(!acceptTitle("신규 가입 3배 증가", f));
  assert.ok(!acceptTitle("이벤트 덕분에 신규 가입 910명", f));
  assert.ok(!acceptTitle("신규 가입 910명, 내년에도 늘 전망", f));
});

import { readFileSync, readdirSync } from "node:fs";
test("JSON 모양별로 읽기", () => {
  const same = (s: string, cols: string[], rows: string[][]) => { const t = T(s); assert.deepEqual(t.columns, cols); assert.deepEqual(t.rows, rows); assert.equal(t.delimiter, "json"); };
  const R = [["가", "1"], ["나", "2"]];
  same('[{"이름":"가","값":1},{"이름":"나","값":2}]', ["이름", "값"], R);
  same('{"status":"ok","result":{"total":2,"items":[{"이름":"가","값":1},{"이름":"나","값":2}]}}', ["이름", "값"], R);
  same('[["이름","값"],["가",1],["나",2]]', ["이름", "값"], R);
  same('{"이름":["가","나"],"값":[1,2]}', ["이름", "값"], R);
  same('{"가":1,"나":2}', ["항목", "값"], R);
  same('{"매출":{"가":1,"나":2}}', ["항목", "값"], R);
  same('{"이름":"가","값":1}\n{"이름":"나","값":2}\n', ["이름", "값"], R);
  same('[{"이름":"가","판매":{"수":1}},{"이름":"나","판매":{"수":2},"비고":null}]', ["이름", "판매.수", "비고"], [["가", "1", ""], ["나", "2", ""]]);
  assert.equal(T('[{"이름":"가, 나","값":"1,200"},{"값":3}]').rows[0][0], "가, 나");
});
test("JSON 오류 안내, JSON 이 아닌 글은 그대로", () => {
  assert.match(err('[{"이름":"가","값":1},{"이름":"나"'), /JSON 형식/);
  assert.match(err('["가","나"]'), /목록을 찾지/);
  assert.match(err("[]"), /목록을 찾지/);
  assert.match(err('[{"이름":"가","값":1}]'), /2행 이상/);
  assert.equal(T("[매출],값\n가,1\n나,2").delimiter, "comma");
});
test("테스트 데이터 8개: 추천과 경고", () => {
  const dir = new URL("./samples/", import.meta.url), read = (n: string) => M(readFileSync(new URL(readdirSync(dir).find((f) => f.startsWith(n))!, dir), "utf8"));
  assert.deepEqual(["01", "02", "03", "04", "05", "06", "07", "08"].map((n) => rankChartTypes(read(n))[0].type), ["line", "bar", "bar", "line", "bar", "bar", "line", "line"]);
  assert.equal(findWarnings(read("04"), look({ axis: 3000 }))[0].visualRatio, 4);
  assert.equal(findWarnings(read("05"), look({ type: "donut" }))[0].code, "TOO_MANY_SLICES");
  assert.equal(read("06").missingCells, 2);
  assert.deepEqual(read("07").series[0].values, [62, 62, 18, 51]);
  assert.equal(read("08").labels.length, 365);
});
test("XML 모양별로 읽기", () => {
  const same = (s: string, cols: string[], rows: string[][]) => { const t = T(s); assert.deepEqual(t.columns, cols); assert.deepEqual(t.rows, rows); assert.equal(t.delimiter, "xml"); };
  const R = [["가", "1"], ["나", "2"]];
  same('<?xml version="1.0" encoding="UTF-8"?>\n<response><header><resultCode>00</resultCode></header><body><items><item><이름>가</이름><값>1</값></item><item><이름>나</이름><값>2</값></item></items><totalCount>2</totalCount></body></response>', ["이름", "값"], R);
  same('<rows><row 이름="가" 값="1"/><row 이름=\'나\' 값="2" /></rows>', ["이름", "값"], R);
  same("<!-- 메모 --><table><thead><tr><th>이름</th><th>값</th></tr></thead><tbody><tr><td>가</td><td>1</td></tr><tr><td>나</td><td>2</td></tr><tr><td>다</td><td>3</td></tr></tbody></table>", ["이름", "값"], [...R, ["다", "3"]]);
  same('<ss:Workbook xmlns:ss="urn:x"><ss:Table><ss:Row><ss:Cell><ss:Data ss:Type="String">이름</ss:Data></ss:Cell><ss:Cell><ss:Data ss:Type="String">값</ss:Data></ss:Cell></ss:Row><ss:Row><ss:Cell><ss:Data ss:Type="String">가</ss:Data></ss:Cell><ss:Cell><ss:Data ss:Type="Number">1</ss:Data></ss:Cell></ss:Row><ss:Row><ss:Cell><ss:Data ss:Type="String">나</ss:Data></ss:Cell><ss:Cell><ss:Data ss:Type="Number">2</ss:Data></ss:Cell></ss:Row></ss:Table></ss:Workbook>', ["이름", "값"], R);
  assert.deepEqual(T("<a><b><n>A&amp;B</n><v><![CDATA[1,200]]></v></b><b><n>&#44032;</n><v/></b></a>").rows, [["A&B", "1,200"], ["가", ""]]);
});
test("XML 오류 안내", () => {
  assert.match(err("<a><b><n>1</n></b><b><n>2</b></a>"), /XML 형식/);
  assert.match(err("<a><b>1</b>"), /XML 형식/);
  assert.match(err("<a><b>1</b><c>2</c></a>"), /목록을 찾지/);
  const t0 = Date.now(); parseTable("<a>" + "<b><n>x</n><v>1</v></b>".repeat(60000) + "</a>"); parseTable("<a " + "x ".repeat(100000)); assert.ok(Date.now() - t0 < 3000, "느림 " + (Date.now() - t0));
});
test("XML 테스트 데이터 3개", () => {
  const dir = new URL("./samples/", import.meta.url), read = (n: string) => M(readFileSync(new URL(readdirSync(dir).find((f) => f.startsWith(n))!, dir), "utf8"));
  const a = read("09"), b = read("10"), c = read("11");
  assert.equal(rankChartTypes(a)[0].type, "line"); assert.deepEqual(a.series.map((s) => s.name), ["초미세먼지", "미세먼지"]); assert.equal(a.labels.length, 6);
  assert.equal(b.labels[3], "운영 & 지원"); assert.deepEqual(b.series[0].values, [42, 31, 14, 19, 8]);
  assert.deepEqual(c.labels, ["머그컵", "텀블러", "에코백", "노트"]); assert.equal(c.series[0].values[0], 1200);
});

import { fitProblem, histBins, treemapTiles, CHART_TYPES } from "../lib/core.ts";
import { readXlsx } from "../lib/xlsx.ts";
const sampleDir = new URL("./samples/", import.meta.url);
const sampleFile = (n: string) => new URL(readdirSync(sampleDir).find((f) => f.startsWith(n))!, sampleDir);
const build = (text: string, split = true) => {
  const t = T(text), roles = detectColumnTypes(t).map((c) => c.type);
  return { m: prepareChart(t, { roles, dropTotal: true, mergeDuplicates: true, split })!, raw: prepareChart(t, { roles, dropTotal: true, mergeDuplicates: false, split: false })! };
};
const sample = (n: string, split = true) => build(readFileSync(sampleFile(n), "utf8"), split);
test("항목 열이 하나 더 있으면 나눠 그리기", () => {
  const { m, raw } = sample("07");
  assert.equal(m.splitBy, "지역"); assert.deepEqual(m.series.map((s) => s.name), ["서울", "부산"]);
  assert.deepEqual(m.labels, ["2026-03-01", "2026-03-02", "2026-03-03", "2026-03-04"]);
  assert.deepEqual(m.series.map((s) => s.values), [[35, 40, null, 51], [27, 22, 18, null]]);
  assert.equal(raw.labels.length, 6);
  assert.deepEqual(sample("07", false).m.series[0].values, [62, 62, 18, 51]);
  const h = sample("17"); assert.equal(h.m.wide.length, 7); assert.equal(h.m.labels.length, 7); assert.equal(rankChartTypes(h.m, h.raw)[0].type, "heatmap");
  assert.match(rankChartTypes(h.m, h.raw)[0].reason, /'시간'이 7가지/);
});
test("새 차트: 어울리는 표와 안 어울리는 표", () => {
  const fit = (n: string, t: (typeof CHART_TYPES)[number]) => { const { m, raw } = sample(n); return fitProblem(m, t, raw); };
  for (const [n, t] of [["12", "stack"], ["12", "stack100"], ["13", "stackarea"], ["14", "scatter"], ["15", "hist"], ["16", "treemap"], ["17", "heatmap"], ["18", "radar"], ["08", "area"]] as const) assert.equal(fit(n, t), null, n + t);
  assert.equal(fit("06", "stack")!.hard, true); assert.equal(fit("03", "stack")!.hard, true); assert.equal(fit("03", "scatter")!.hard, true);
  assert.equal(fit("07", "stack")!.hard, false); assert.equal(fit("13", "treemap")!.hard, false); assert.equal(fit("03", "hist")!.hard, false);
  const { m, raw } = sample("08"); assert.equal(findWarnings(m, look({ type: "treemap" }), raw)[0].code, "BAD_FIT"); assert.equal(findWarnings(m, look({ type: "treemap" }), raw)[0].fix.type, "line");
  for (const n of ["01", "06", "12", "14", "15", "17"]) { const s = sample(n); assert.equal(new Set(rankChartTypes(s.m, s.raw).map((x) => x.type)).size, 13); for (const x of rankChartTypes(s.m, s.raw)) assert.ok(x.reason, n + x.type); }
});
test("히스토그램 구간과 트리맵 넓이", () => {
  const v = sample("15").raw.series[0].values, b = histBins(v);
  assert.equal(b.reduce((a, x) => a + x.count, 0), 200); for (const x of b) assert.equal(x.count, x === b[b.length - 1] ? v.filter((y) => y! >= x.from).length : v.filter((y) => y! >= x.from && y! < x.to).length);
  assert.equal(histBins([5, 5, 5])[0].count, 3); assert.deepEqual(histBins([]), []);
  const { m } = sample("16"), t = treemapTiles(m, 300, 200), sum = t.reduce((a, x) => a + x.value, 0);
  for (const x of t) { assert.ok(Math.abs((x.w * x.h) / 60000 - x.value / sum) < 1e-9); assert.ok(x.x > -1e-6 && x.y > -1e-6 && x.x + x.w < 300.001 && x.y + x.h < 200.001); }
});
test("엑셀 읽기", async () => {
  const f = readFileSync(sampleFile("19")), s = await readXlsx(f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength) as ArrayBuffer);
  assert.deepEqual(s.map((x) => [x.name, x.rows]), [["월별 실적", 6], ["지점별", 5], ["일별", 20]]);
  assert.deepEqual(s[0].text.split("\n").slice(0, 2), ["월\t매출\t목표 달성률", "2026-01\t4120\t82%"]);
  assert.equal(s[2].text.split("\n")[1], "2026-12-01\t100");
  assert.deepEqual(detectColumnTypes(T(s[0].text)).map((c) => c.type), ["date", "number", "number"]);
  await assert.rejects(readXlsx(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]).buffer), /옛 엑셀/);
  await assert.rejects(readXlsx(new TextEncoder().encode("엑셀이 아닌 글").buffer as ArrayBuffer), /읽지 못했어요/);
});

test("게시: 그리지 않은 열과 원본은 내보내지 않는다", async () => {
  const { makeEmbed, same, newCode, isCode, embedCode } = await import("../lib/embed.ts");
  const p = parseTable("이름,담당자,매출,원가\n가,홍길동,10,5\n나,김철수,20,9\n합계,,30,14"); assert.ok(p.ok);
  const roles = ["category", "skip", "number", "number"] as Role[];
  const model = prepareChart(p.table, { roles, dropTotal: true, mergeDuplicates: true })!;
  const base = { model, raw: model, title: "t", note: "", palette: "blue", axis: "auto" as const, fold: false, numbers: "short" as const };
  const d = makeEmbed({ ...base, type: "donut" }, { table: true, mark: true, theme: "light" });
  const s = JSON.stringify(d);
  for (const x of ["홍길동", "담당자", "원가", "합계"]) assert.ok(!s.includes(x), x);
  assert.equal(d.model.wide.length, 1);
  assert.equal(makeEmbed({ ...base, type: "bar" }, { table: false, mark: true, theme: "light" }).model.wide.length, 0);
  assert.ok(same({ a: 1, b: [{ c: 2, d: null }] }, { b: [{ d: null, c: 2 }], a: 1 })); assert.ok(!same({ a: 1 }, { a: 2 }));
  assert.ok(isCode(newCode())); assert.notEqual(newCode(), newCode());
  assert.ok(!embedCode("https://x/e/1", '"><script>', 400).includes("<script>"));
});

test("허용할 사이트: 주소를 이름으로 줄이고, 비슷한 이름은 통과시키지 않는다", async () => {
  const { cleanDomain, hostAllowed, frameRule } = await import("../lib/embed.ts");
  assert.equal(cleanDomain(" https://www.MyBlog.tistory.com/12?a=1 "), "myblog.tistory.com");
  assert.equal(cleanDomain("한글.한국"), "xn--bj0bj06e.xn--3e0b707e");
  for (const x of ["", "com", "a b.com", "127.0.0.1", "localhost", "a.com;script-src *", "javascript:alert(1)"]) assert.equal(cleanDomain(x), null, x);
  assert.ok(hostAllowed("a.com", ["a.com"]) && hostAllowed("blog.a.com", ["a.com"]));
  assert.ok(!hostAllowed("evil-a.com", ["a.com"]) && !hostAllowed("a.com.evil.com", ["a.com"]) && !hostAllowed("", ["a.com"]));
  assert.ok(!frameRule(["a.com; script-src *"]).includes("script-src"));
});

test("AI 제목: 숫자는 맞아도 뜻이나 단위를 지어내면 버린다", () => {
  const f = ["서울이 4,820만으로 가장 많다", "서울과 경기가 전체의 60.6%를 차지한다", "서울은 광주의 5배다"], about = "지역별 매출";
  for (const bad of ["서울·경기 지역 인구 비중 60.6%", "서울 인구, 광주의 5배 규모", "서울 4,820만 명 및 지역별 인구 분포", "서울 4,820만 원으로 최고", "서울 이익, 광주의 5배"]) assert.ok(!acceptTitle(bad, f, about), bad);
  for (const good of ["서울 매출 4,820만으로 최고", "서울·경기, 매출의 60.6%", "서울 매출은 광주의 5배", "지역별 매출, 서울이 가장 많아"]) assert.ok(acceptTitle(good, f, about), good);
  assert.ok(acceptTitle("서울 4,820만 원으로 최고", f, "지역별 매출(원)"));
});
