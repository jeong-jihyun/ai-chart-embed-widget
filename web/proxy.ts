import { NextResponse, type NextRequest } from "next/server";
import { frameRule, hostAllowed, hostOf, isCode, rpc } from "./lib/embed.ts";

// 붙인 차트에 '허용할 사이트' 규칙을 붙인다. 브라우저가 규칙을 보고 다른 사이트 안에서는 열지 않는다.
export async function proxy(req: NextRequest) {
  const headers = new Headers(req.headers);
  headers.delete("x-glance-rule");
  const code = req.nextUrl.pathname.split("/")[2] ?? "";
  if (!isCode(code) || req.headers.get("sec-fetch-dest") === "document") return NextResponse.next({ request: { headers } });
  let domains: string[] | null = null;
  try { domains = await rpc<string[] | null>("glance_rule", { p_code: code }, 5000); }
  catch { headers.set("x-glance-rule", "failed"); } // 규칙을 못 읽으면 화면 쪽에서 제한 있는 차트를 열지 않는다
  const res = NextResponse.next({ request: { headers } });
  // 허용하지 않은 사이트인 것이 분명하면 화면(page.tsx)이 내용 없이 안내만 보여 준다. 규칙까지 붙이면 안내 대신 브라우저 오류가 나온다
  const from = hostOf(req.headers.get("referer")), told = from && from !== req.nextUrl.hostname && !hostAllowed(from, domains ?? []);
  if (domains?.length && !told) res.headers.set("Content-Security-Policy", frameRule(domains));
  return res;
}
export const config = { matcher: "/e/:code" };
