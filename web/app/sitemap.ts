import type { MetadataRoute } from "next";
import { rpc } from "@/lib/embed.ts";

export const dynamic = "force-dynamic";
/** '검색에도 공개'로 게시한 차트만 검색 엔진에 알린다 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const B = "https://glance-chart.vercel.app";
  const list = await rpc<{ code: string; published_at: string }[]>("glance_public", {}).catch(() => []);
  return [{ url: B }, ...list.map((e) => ({ url: `${B}/e/${e.code}`, lastModified: e.published_at }))];
}
