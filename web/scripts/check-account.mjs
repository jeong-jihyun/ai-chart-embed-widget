// 로그인·저장·게시·붙이기를 네 가지 화면 크기에서 눌러 본다.
// NEXT_PUBLIC_SUPABASE_URL=http://localhost:4000 npm run build && npm start 뒤에: CHROMIUM_PATH=… node scripts/check-account.mjs
import { chromium } from "playwright";
import { db, start } from "./mock-server.mjs";
const B = "http://localhost:3000", out = "layout-check/", errs = [], ok = (c, m) => { if (!c) errs.push(m); };
const stop = start(B), b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--host-resolver-rules=MAP blog.example.com:80 127.0.0.1:5000, MAP other.example.org:80 127.0.0.1:5001"] }), first = structuredClone(db);
for (const [w, h] of [[390, 844], [884, 1104], [1440, 900], [320, 700]]) {
  Object.assign(db, structuredClone(first));
  const c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: w < 1000 }); await c.grantPermissions(["clipboard-read", "clipboard-write"], { origin: B });
  const p = await c.newPage(); p.setDefaultTimeout(9000);
  p.on("pageerror", (e) => errs.push(w + " " + e)); p.on("console", (m) => m.type() === "error" && !/status of (403|409|500)|frame-ancestors/.test(m.text()) && errs.push(w + " " + m.text().slice(0, 200)));
  const shot = async (n, pg = p) => { await pg.waitForTimeout(350); const o = await pg.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); ok(o <= 0, `${w} ${n} 넘침 ${o}`); await pg.screenshot({ path: `${out}g${w}-${n}.png`, fullPage: true }); };
  const make = async (s) => { await p.goto(B + "/create"); await p.getByRole("button", { name: s }).click(); await p.waitForTimeout(400); await p.getByRole("button", { name: "추천 차트 보기" }).click(); await p.waitForURL("**/recommend"); await p.getByRole("button", { name: "이 차트로 편집하기" }).click(); await p.waitForURL("**/edit"); };
  const save = () => p.getByRole("button", { name: "보관함에 저장" }).click(), btn = (n) => p.getByRole("button", { name: n, exact: true }), say = (t) => p.getByText(t).first().waitFor();
  try {
    // 로그인 전 저장 → 이메일 로그인 → 옮기기
    await make("지역별 매장 매출"); await save(); await p.waitForURL("**/library"); await say("이 브라우저에만 저장돼요");
    await p.goto(B + "/login"); await p.getByLabel("이메일").fill("hong@example.com"); await btn("인증번호 받기").click();
    await p.getByLabel("인증번호").fill("000000"); await say("번호가 맞지 않거나"); await p.getByLabel("인증번호").fill(""); await p.getByLabel("인증번호").fill("123456"); await p.waitForURL("**/library");
    await btn("내 계정으로 옮기기").waitFor(); ok(!db.charts.length, w + " 저절로 옮김"); await btn("내 계정으로 옮기기").click(); await say("차트 1개를 옮겼어요"); ok(db.charts.length === 1, w + " 옮기기");
    // 저장 실패 → 다시 저장
    await make("월별 가입·탈퇴"); db.fail = true; await save(); await say("저장하지 못했어요"); db.fail = false; await save(); await p.waitForURL("**/library"); await p.waitForTimeout(300); ok(db.charts.length === 2, w + " 저장");
    // 게시
    await p.getByRole("link", { name: "지역별 매장 매출 게시" }).click(); await btn("게시하기").waitFor(); await p.waitForTimeout(500); await shot("1before");
    ok(!db.embeds.length, w + " 저절로 게시"); await btn("게시하기").click(); await say("게시했어요"); await btn("게시됨").waitFor(); await p.waitForTimeout(700); ok(await btn("복사").first().evaluate((e) => { const r = e.getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight - (innerWidth < 1080 ? 130 : 70); }), w + " 게시 뒤 복사 버튼이 화면 밖"); await p.screenshot({ path: `${out}g${w}-2view.png` }); await shot("2live");
    const first1 = db.embeds[0], sent = JSON.stringify(first1.data); ok(!sent.includes("합계") && !sent.includes("roles"), w + " 원본 새어 나감");
    await btn("복사").first().click(); await say("붙이는 코드를 복사했어요"); db.host = await p.evaluate(() => navigator.clipboard.readText()); ok(/^<iframe .*<\/iframe>$/.test(db.host), w + " 코드 " + db.host);
    // 다른 사이트에 붙이기 (로그인하지 않은 독자)
    const rc = await b.newContext({ viewport: { width: w, height: h } }), r = await rc.newPage(); r.on("pageerror", (e) => errs.push(w + " 독자 " + e));
    const f = r.frameLocator("iframe"), size = () => r.locator("iframe").evaluate((e) => e.clientHeight), need = () => r.frames()[1].evaluate(() => document.documentElement.scrollHeight);
    await r.goto("http://localhost:5000"); await f.locator(".chart svg").waitFor(); await shot("3blog", r); ok(await need() <= await size() + 1, `${w} 붙인 높이 ${await size()} < ${await need()}`);
    ok(await f.getByText("숫자를 표로 보기").count() === 0 && await f.getByText("한눈으로 만든 차트").count() === 1, w + " 기본값");
    // 고쳐서 저장만 하면 그대로, 다시 게시하면 바뀜
    await btn("편집").click(); await p.waitForURL("**/edit"); await p.getByLabel(/^제목/).first().fill("새 제목"); await btn("게시하기").click(); await p.waitForURL("**/publish/**"); await say("아직 붙인 곳에 반영되지 않았어요"); await shot("4changed");
    await r.reload(); await f.getByRole("heading", { name: "지역별 매장 매출" }).waitFor();
    await p.getByRole("switch", { name: /숫자를 표로 보기/ }).click(); await p.getByRole("switch", { name: /어두운 배경/ }).click(); await btn("다시 게시").click(); await say("붙인 곳에도 바뀐"); ok(db.embeds.length === 1 && db.embeds[0].code === first1.code, w + " 같은 코드");
    await r.reload(); await f.getByRole("heading", { name: "새 제목" }).waitFor(); await f.getByText("숫자를 표로 보기").click(); await f.getByRole("cell").first().waitFor(); await shot("5dark", r);
    await p.reload(); await btn("게시됨").waitFor(); // 순서가 바뀐 자료와 비교해도 '고침'으로 보지 않는다
    // 실패·멈추기·다시
    await p.getByRole("switch", { name: /표시/ }).click(); db.fail = true; await btn("다시 게시").click(); await say("게시하지 못했어요"); await r.reload(); await f.getByText("불러오지 못했어요").waitFor(); db.fail = false;
    await btn("게시 멈추기").click(); await btn("멈추기").click(); await say("게시를 멈췄어요"); await r.reload(); await f.getByText("지금은 볼 수 없는").waitFor(); await shot("6gone", r);
    await btn("게시하기").click(); await btn("게시됨").waitFor(); ok(db.embeds[0].code === first1.code, w + " 멈춘 뒤 코드");
    // 조회 수: 독자가 연 것만, 30분 안 새로 고침은 한 번
    db.views.length = 0; const r2 = await rc.newPage(); await r2.goto("http://blog.example.com/"); await r2.frameLocator("iframe").locator(".chart svg").waitFor(); await r2.waitForTimeout(300); await r2.reload(); await r2.frameLocator("iframe").locator(".chart svg").waitFor(); await r2.waitForTimeout(300); ok(db.views.join() === "blog.example.com", w + " 조회 수 " + db.views.join());
    // 허용할 사이트: 주소를 붙여넣어도 이름만, 다른 사이트·출처를 숨긴 사이트·직접 열기는 막힘
    const site = p.getByLabel("허용할 사이트"); await site.fill("엉뚱한 글"); await btn("넣기").click(); await say("사이트 주소를 확인해"); await site.fill("https://www.example.com/post/1"); await btn("넣기").click(); await say("허용할 사이트를 바꿨어요"); ok(db.embeds[0].domains.join() === "example.com", w + " 사이트 " + db.embeds[0].domains);
    const link = `${B}/e/${first1.code}`, bad = await rc.newPage(), inner = bad.frameLocator("iframe");
    await r2.reload(); await r2.frameLocator("iframe").locator(".chart svg").waitFor();
    await bad.goto("http://other.example.org/"); await inner.getByText("허용한 사이트에서만").waitFor(); ok(!(await bad.frames()[1].content()).includes("새 제목"), w + " 막힌 화면에 내용"); await shot("b-block", bad);
    await bad.goto("http://other.example.org/quiet"); await bad.waitForTimeout(500); ok(await inner.locator(".chart").count().catch(() => 0) === 0, w + " 출처 숨긴 사이트에서 열림");
    await bad.goto(link); await bad.getByText("허용한 사이트에서만").waitFor(); ok(!(await bad.title()).includes("새 제목"), w + " 막힌 제목"); await shot("c-access");
    await p.getByRole("button", { name: "example.com 빼기" }).click(); await p.waitForTimeout(400); await bad.goto(link); await bad.locator(".chart svg").waitFor();
    // 공개 범위: 검색 허용, 나만 보기 (주인은 직접 열면 보임), 되돌리기
    const robots = () => bad.locator('meta[name="robots"]').first().getAttribute("content"); ok((await robots()).includes("noindex"), w + " 링크는 검색 제외");
    await p.getByRole("radio", { name: /검색에도 공개/ }).click(); await say("볼 수 있는 사람을 바꿨어요"); await bad.goto(link); ok(!(await robots()).includes("noindex"), w + " 검색 허용"); ok((await (await bad.request.get(B + "/sitemap.xml")).text()).includes(first1.code), w + " 사이트맵");
    await p.getByRole("radio", { name: /^나만/ }).click(); await say("이제 나만 볼 수 있어요"); await bad.goto(link); await bad.getByText("지금은 볼 수 없는").waitFor(); ok(await btn("복사").count() === 0, w + " 나만일 때 코드"); await shot("d-private");
    const me = await c.newPage(); await me.goto(link); await me.getByText("나만 볼 수 있는 차트예요").waitFor(); await me.locator(".chart svg").waitFor(); await shot("e-me", me); await me.close(); await r2.reload(); await r2.frameLocator("iframe").getByText("지금은 볼 수 없는").waitFor();
    db.fail = true; await p.getByRole("radio", { name: /링크를 아는/ }).click(); await say("바꾸지 못했어요"); ok(await p.getByRole("radio", { name: /^나만/ }).getAttribute("aria-checked") === "true", w + " 실패 뒤 범위"); db.fail = false; await p.getByRole("radio", { name: /링크를 아는/ }).click(); await say("볼 수 있는 사람을 바꿨어요");
    // 데이터만 바꾸기: 같은 코드, 같은 모양
    await p.getByRole("link", { name: "데이터만 바꾸기" }).click(); await p.waitForURL("**/replace/**"); const area = p.getByLabel("새 표 데이터"); await area.fill("지역,이익\n서울,5\n부산,3"); await say("전에 쓰던 열이 없어요: 매출"); await shot("f-lost");
    await area.fill("지역,매출\n서울,900\n제주,700\n합계,1600"); await say("열은 그대로예요"); await p.getByLabel(/^제목/).fill("12월 지역 매출"); await shot("g-replace"); await btn("바꾸고 다시 게시").click(); await p.waitForURL("**/publish/**"); await say("붙인 곳에도 새 데이터가");
    ok(db.embeds.length === 1 && db.embeds[0].code === first1.code && db.embeds[0].data.theme === "dark" && db.embeds[0].data.model.labels.join() === "서울,제주" && db.charts.length === 2, w + " 바꾼 자료"); await r2.reload(); await r2.frameLocator("iframe").getByRole("heading", { name: "12월 지역 매출" }).waitFor(); await btn("게시됨").waitFor(); await say(/^조회 \d/); await shot("h-stats");
    // 보관함: 거르기, 게시 중 지우기, 되돌리면 코드도 살아남
    await p.goto(B + "/library"); await p.getByRole("radio", { name: /게시 중 1/ }).click(); ok(await p.locator(".chart-card").count() === 1, w + " 거르기"); await shot("7lib");
    await p.getByRole("button", { name: "12월 지역 매출 삭제" }).click(); await say("조회 수도 지워져요"); await shot("8ask"); await btn("지우기").click(); await btn("되돌리기").waitFor(); ok(!db.embeds.length, w + " 지우기"); await btn("되돌리기").click(); await p.waitForTimeout(500); ok(db.embeds[0]?.code === first1.code && db.charts.length === 2, w + " 되돌리기");
    // 나머지 앱 화면은 남의 사이트 안에서 열리지 않는다
    db.host = `<iframe src="${B}/settings"></iframe>`; await r.goto("http://localhost:5000"); await r.waitForTimeout(500); ok(!r.frames()[1]?.url().includes("/settings") || await r.frames()[1].locator("h1").count() === 0, w + " 앱 화면이 끼워짐"); await rc.close();
    // 로그아웃, 소셜 로그인 뒤 만들던 차트 이어 게시
    await p.goto(B + "/settings"); await btn("로그아웃").click(); await say("로그인하지 않았어요"); await make("월 지출 비율"); await btn("게시하기").click(); await p.waitForURL("**/login"); db.user = { ...db.user, app_metadata: { provider: "kakao" }, user_metadata: { name: "홍길동" } };
    await btn("카카오로 로그인").click(); await p.waitForURL("**/create/edit"); ok(decodeURIComponent(db.authorize).includes("redirect_to=" + B + "/login"), w + " 돌아올 주소"); await btn("게시하기").click(); await p.waitForURL("**/publish/**"); await btn("게시하기").click(); await btn("게시됨").waitFor(); await shot("9donut");
    await p.goto(B + "/settings"); await p.getByRole("button", { name: /모두 지우기/ }).click(); await shot("a-set"); await p.getByRole("button", { name: /개 지우기/ }).click(); await say("모두 지웠어요"); ok(!db.charts.length && !db.embeds.length, w + " 모두 지우기");
  } catch (e) { errs.push(w + " 멈춤: " + String(e).split("\n").slice(0, 4).join(" ")); await p.screenshot({ path: `${out}g${w}-error.png` }); }
  await c.close();
}
console.log("오류", errs.length); errs.forEach((e) => console.log("-", e)); await b.close(); stop(); process.exit(errs.length ? 1 : 0);
