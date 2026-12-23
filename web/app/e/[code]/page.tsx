import type { Metadata } from "next";
import { cache } from "react";
import { EmbedView } from "@/components/EmbedView";
import { SB_KEY, SB_URL } from "@/lib/config.ts";
import { isCode, type EmbedData } from "@/lib/embed.ts";

export const dynamic = "force-dynamic"; // 게시를 멈추거나 다시 게시하면 바로 반영되어야 한다

const load = cache(async (code: string): Promise<EmbedData | "none" | "error"> => {
  if (!isCode(code)) return "none";
  try {
    const r = await fetch(`${SB_URL}/rest/v1/rpc/glance_embed`, { method: "POST", cache: "no-store", signal: AbortSignal.timeout(8000), headers: { apikey: SB_KEY, "content-type": "application/json" }, body: JSON.stringify({ p_code: code }) });
    if (!r.ok) return "error";
    const d = (await r.json()) as EmbedData | null;
    return d?.v === 1 && Array.isArray(d.model?.labels) ? d : "none";
  } catch { return "error"; }
});
type P = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const d = await load((await params).code), robots = { index: false, follow: false }; // 링크를 아는 사람만 보도록 검색에 넣지 않는다
  if (typeof d === "string") return { title: "볼 수 없는 차트", robots };
  return { title: d.title, description: d.note || undefined, robots, openGraph: { title: d.title, description: d.note || "한눈으로 만든 차트", type: "article" } };
}
export default async function Embed({ params }: P) {
  const d = await load((await params).code);
  if (typeof d === "string") return <article className="embed gone"><p>{d === "none" ? "지금은 볼 수 없는 차트예요." : "차트를 불러오지 못했어요. 잠시 뒤 새로 고쳐 주세요."}</p></article>;
  return <EmbedView d={d} fill />;
}
