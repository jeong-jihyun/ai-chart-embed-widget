// 접근성 자동 점검(axe). 가짜 서버로 로그인한 화면까지 밝은 화면·어두운 화면 둘 다 본다. 실행 방법은 check-account.mjs와 같다.
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { db, start } from "./mock-server.mjs";
const B = "http://localhost:3000", axe = readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8"), bad = new Map();
const stop = start(B), b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
for (const theme of ["light", "dark"]) {
  db.charts = []; db.embeds = [];
  const c = await b.newContext({ viewport: { width: 390, height: 844 } }), p = await c.newPage(); p.setDefaultTimeout(9000);
  await c.addInitScript((t) => { if (!localStorage.getItem("glance.settings")) localStorage.setItem("glance.settings", JSON.stringify({ theme: t })); }, theme);
  const scan = async (name) => {
    await p.waitForTimeout(500); await p.evaluate(axe);
    const r = await p.evaluate(() => window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"] }));
    for (const v of r.violations) for (const n of v.nodes) { if (v.id === "color-contrast" && n.target.join() === ".naver") continue; /* 네이버 로그인 단추 색은 네이버가 정한 규칙 */ const k = `${v.id} | ${n.target.join(" ")} | ${(n.any[0]?.message ?? v.help).slice(0, 150)}`; bad.set(k, [...(bad.get(k) ?? []), `${theme}:${name}`]); }
  };
  await p.goto(B); await scan("홈"); await p.goto(B + "/login"); await scan("로그인"); await p.getByLabel("이메일").fill("a@example.com"); await p.getByRole("button", { name: "인증번호 받기" }).click(); await p.getByLabel("인증번호").waitFor(); await scan("번호"); await p.getByLabel("인증번호").fill("123456"); await p.waitForURL("**/library"); await scan("빈 보관함");
  await p.goto(B + "/create"); await scan("빈 만들기"); await p.getByRole("button", { name: "지역별 매장 매출" }).click(); await p.waitForTimeout(400); await scan("만들기"); await p.getByRole("button", { name: "추천 차트 보기" }).click(); await p.waitForURL("**/recommend"); await scan("추천"); await p.getByRole("button", { name: "이 차트로 편집하기" }).click(); await p.waitForURL("**/edit"); await scan("편집 글");
  await p.getByRole("tab", { name: "세로축" }).click(); await p.getByRole("radio", { name: "직접 정하기" }).click(); await p.getByLabel("세로축 시작 값").fill("900만"); await scan("편집 축 경고");
  await p.getByRole("tab", { name: "모양" }).click(); for (const t of ["도넛", "선", "표", "트리맵", "히스토그램", "히트맵"]) { await p.getByRole("radio", { name: t, exact: true }).click(); await scan("모양 " + t); }
  await p.getByRole("radio", { name: "막대", exact: true }).click(); await p.getByRole("button", { name: "게시하기" }).click(); await p.waitForURL("**/publish/**"); await scan("게시 전"); await p.getByRole("button", { name: "게시하기" }).click(); await p.getByText("게시 중").first().waitFor(); await p.waitForTimeout(3500); await scan("게시 중");
  const e = db.embeds[0]; await p.goto(`${B}/replace/${e.chart_id}`); await p.getByLabel("새 표 데이터").fill("지역,매출\n가,1\n나,2"); await scan("데이터 바꾸기"); await p.goto(B + "/library"); await scan("보관함"); await p.goto(B + "/settings"); await scan("설정"); await p.goto(`${B}/e/${e.code}`); await scan("붙인 차트"); await p.goto(`${B}/e/AAAAAAAAAAAA`); await scan("없는 차트"); await p.goto(B + "/nope"); await scan("없는 화면");
  if (await p.goto(B + "/privacy").then((r) => r.ok())) await scan("개인정보");
  await c.close();
}
console.log("접근성 문제", bad.size); for (const [k, w] of bad) console.log("-", k, "\n   ", [...new Set(w)].slice(0, 6).join(", ")); await b.close(); stop(); process.exit(bad.size ? 1 : 0);
