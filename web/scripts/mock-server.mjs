// 화면 시험용 가짜 Supabase(4000)와, 다른 사이트 흉내(5000). 실제 DB에 쓰지 않는다.
import http from "node:http";
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
export const db = { charts: [], embeds: [], views: [], fail: false, user: { id: "11111111-1111-4111-8111-111111111111", aud: "authenticated", role: "authenticated", email: "hong@example.com", app_metadata: { provider: "email" }, user_metadata: {}, created_at: "2026-12-23T00:00:00Z" }, authorize: "", host: "" };
const session = () => { const exp = Math.floor(Date.now() / 1e3) + 3600; return { access_token: `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: db.user.id, exp })}.c2ln`, token_type: "bearer", expires_in: 3600, expires_at: exp, refresh_token: "r", user: db.user }; };
const sort = (o) => (Array.isArray(o) ? o.map(sort) : o && typeof o === "object" ? Object.fromEntries(Object.keys(o).sort((a, b) => a.length - b.length || (a < b ? -1 : 1)).map((k) => [k, sort(o[k])])) : o); // jsonb처럼 칸 순서를 바꾼다
export const start = (app) => {
  const api = http.createServer(async (q, r) => {
    const u = new URL(q.url, "http://localhost:4000"), m = q.method, cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
    let body = ""; for await (const c of q) body += c; const j = body ? JSON.parse(body) : null;
    const out = (s, o, h = {}) => { r.writeHead(s, { ...cors, "content-type": "application/json", ...h }); r.end(o === undefined ? undefined : JSON.stringify(o)); };
    if (m === "OPTIONS") return out(200);
    const p = u.pathname, eq = (k) => u.searchParams.get(k)?.slice(3);
    if (p.endsWith("/otp")) return out(200, {});
    if (p.endsWith("/verify")) return j.token === "123456" ? out(200, session()) : out(403, { code: 403, error_code: "otp_expired", msg: "Token has expired or is invalid" });
    if (p.endsWith("/token")) return out(200, session());
    if (p.endsWith("/logout")) return out(204);
    if (p.endsWith("/user")) return out(200, db.user);
    if (p.endsWith("/authorize")) { db.authorize = q.url; return out(302, undefined, { location: app + "/login?code=abc" }); }
    const shown = (c) => db.embeds.find((e) => e.code === c && e.live && e.scope !== "private");
    if (p.includes("/rpc/") && db.fail) return out(500, {});
    if (p.endsWith("/glance_open")) { const e = shown(j.p_code); return out(200, e ? { data: e.data, scope: e.scope, domains: e.domains } : null); }
    if (p.endsWith("/glance_rule")) return out(200, shown(j.p_code)?.domains ?? null);
    if (p.endsWith("/glance_view")) { if (shown(j.p_code)) db.views.push(j.p_host); return out(204); }
    if (p.endsWith("/glance_public")) return out(200, db.embeds.filter((e) => e.live && e.scope === "public" && !e.domains.length).map((e) => ({ code: e.code, published_at: e.published_at })));
    if (p.endsWith("/glance_live")) return out(200, db.embeds.filter((e) => e.live).map((e) => ({ chart_id: e.chart_id, scope: e.scope, views: db.views.length })));
    if (p.endsWith("/glance_stats")) { const hosts = [...new Set(db.views)].map((host) => ({ host, n: db.views.filter((v) => v === host).length })); return out(200, { total: db.views.length, days: Array.from({ length: 14 }, (_, i) => ({ day: `2026-12-${10 + i}`, n: i === 13 ? db.views.length : (i * 7) % 5 })), hosts }); }
    if (db.fail) return out(500, { message: "x" });
    if (p.endsWith("/glance_charts")) {
      if (m === "GET") return out(200, db.charts);
      if (m === "POST") { db.charts = [sort(j), ...db.charts.filter((c) => c.id !== j.id)]; return out(201); }
      if (m === "DELETE") { const id = eq("id"); db.charts = id ? db.charts.filter((c) => c.id !== id) : []; db.embeds = db.embeds.filter((e) => db.charts.some((c) => c.id === e.chart_id)); return out(204); }
    }
    if (p.endsWith("/glance_embeds")) {
      const id = eq("chart_id"), code = eq("code");
      if (m === "GET") return out(200, db.embeds.filter((e) => (code ? e.code === code : e.chart_id === id)));
      if (m === "POST") { if (db.embeds.some((e) => e.chart_id === j.chart_id)) return out(409, { code: "23505", message: "duplicate" }); db.embeds.push(sort(j)); return out(201); }
      if (m === "PATCH") { const e = db.embeds.find((x) => x.chart_id === id); if (e) Object.assign(e, sort(j)); return out(200, e ? [{ code: e.code }] : []); }
    }
    out(404, {});
  }).listen(4000);
  const blog = http.createServer((q, r) => { r.writeHead(200, { "content-type": "text/html; charset=utf-8" }); r.end(`<!doctype html><meta name=viewport content="width=device-width"><body style="font:16px sans-serif;max-width:760px;margin:20px auto;padding:0 16px"><h1>내 블로그</h1><p>이번 달 매출입니다.</p>${db.host}<p>본문이 이어집니다.</p>`); }).listen(5000);
  const other = http.createServer((q, r) => { r.writeHead(200, { "content-type": "text/html; charset=utf-8", ...(q.url === "/quiet" ? { "referrer-policy": "no-referrer" } : {}) }); r.end(`<!doctype html><body><h1>남의 사이트</h1>${db.host}`); }).listen(5001);
  return () => { other.close(); other.closeAllConnections(); api.close(); api.closeAllConnections(); blog.close(); blog.closeAllConnections(); };
};
