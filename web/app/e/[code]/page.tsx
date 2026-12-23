import type { Metadata } from "next";
import { headers } from "next/headers";
import { cache } from "react";
import { EmbedView } from "@/components/EmbedView";
import { Gate, ViewCount } from "@/components/EmbedExtras";
import { hostAllowed, hostOf, isCode, rpc, type EmbedData, type Scope } from "@/lib/embed.ts";

export const dynamic = "force-dynamic"; // 게시를 멈추거나 다시 게시하면 바로 반영되어야 한다

type Open = { data: EmbedData; scope: Scope; domains: string[] };
const load = cache(async (code: string): Promise<Open | "none" | "error" | "blocked"> => {
  if (!isCode(code)) return "none";
  let o: Open | null;
  try { o = await rpc<Open | null>("glance_open", { p_code: code }); } catch { return "error"; }
  if (o?.data?.v !== 1 || !Array.isArray(o.data.model?.labels)) return "none";
  if (o.domains.length) {
    const h = await headers(), from = hostOf(h.get("referer")), own = (h.get("host") ?? "").split(":")[0];
    if (h.get("x-glance-rule") === "failed") return "error";
    // 어디서 열었는지 알 수 없으면(from 없음) proxy.ts가 붙인 규칙으로 브라우저가 막는다
    if (from !== own && (from ? !hostAllowed(from, o.domains) : h.get("sec-fetch-dest") === "document")) return "blocked";
  }
  return o;
});
type P = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const o = await load((await params).code);
  if (typeof o === "string") return { title: "볼 수 없는 차트", robots: { index: false, follow: false } };
  const { title, note } = o.data, open = o.scope === "public" && !o.domains.length;
  return { title, description: note || undefined, robots: { index: open, follow: open }, openGraph: { title, description: note || "한눈으로 만든 차트", type: "article" } };
}
export default async function Embed({ params }: P) {
  const { code } = await params, o = await load(code);
  if (o === "none") return <Gate code={isCode(code) ? code : ""} />;
  if (typeof o === "string") return <article className="embed gone"><h1>{o === "blocked" ? "주인이 허용한 사이트에서만 볼 수 있는 차트예요." : "차트를 불러오지 못했어요. 잠시 뒤 새로 고쳐 주세요."}</h1></article>;
  return <><EmbedView d={o.data} fill /><ViewCount code={code} /></>;
}
