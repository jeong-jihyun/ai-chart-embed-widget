// 공용 Supabase(다른 프로젝트와 함께 씀)
import { createClient } from "@supabase/supabase-js";
import { SB_KEY, SB_URL } from "./config.ts";
import type { EmbedData, Scope } from "./embed.ts";
import type { Draft, SavedChart } from "./store.tsx";

export const sb = createClient(
  SB_URL, SB_KEY,
  { auth: { flowType: "pkce", storageKey: "glance.auth", detectSessionInUrl: true, persistSession: true, autoRefreshToken: true } },
);

export type SaveError = "" | "full" | "network" | "login";
const reason = (e: { message?: string; code?: string } | null): SaveError =>
  !e ? "" : /GLANCE_QUOTA/.test(e.message ?? "") || e.code === "23514" ? "full" : e.code === "42501" || /JWT|PGRST30/.test(`${e.message} ${e.code}`) ? "login" : "network";

type Row = { id: string; title: string; data: Draft & { type: SavedChart["type"] }; updated_at: string };

export async function fetchCharts(): Promise<{ list: SavedChart[]; error: SaveError }> {
  const { data, error } = await sb.from("glance_charts").select("id,title,data,updated_at").order("updated_at", { ascending: false }).limit(100);
  return { list: ((data ?? []) as Row[]).map((r) => ({ ...r.data, id: r.id, title: r.title, updatedAt: Date.parse(r.updated_at) })), error: reason(error) };
}
export async function putChart(c: SavedChart): Promise<SaveError> {
  const { id, title, updatedAt, ...data } = c;
  const { error } = await sb.from("glance_charts").upsert({ id, title: title.slice(0, 200), data, updated_at: new Date(updatedAt).toISOString() });
  return reason(error);
}
export async function dropChart(id: string): Promise<SaveError> {
  return reason((await sb.from("glance_charts").delete().eq("id", id)).error);
}
export async function dropAll(owner: string): Promise<SaveError> {
  return reason((await sb.from("glance_charts").delete().eq("owner", owner)).error);
}

/* ---------- 게시 ---------- */
export type Embed = { code: string; chart_id: string; live: boolean; published_at: string; data: EmbedData; scope: Scope; domains: string[] };
export type Rule = Pick<Embed, "scope" | "domains">;
export type LiveInfo = { scope: Scope; views: number };
export async function fetchLive(): Promise<{ live: Record<string, LiveInfo>; error: SaveError }> {
  const { data, error } = await sb.rpc("glance_live");
  return { live: Object.fromEntries(((data ?? []) as ({ chart_id: string } & LiveInfo)[]).map((r) => [r.chart_id, { scope: r.scope, views: Number(r.views) }])), error: reason(error) };
}
export async function fetchEmbed(chartId: string): Promise<{ embed: Embed | null; error: SaveError }> {
  const { data, error } = await sb.from("glance_embeds").select("code,chart_id,live,published_at,data,scope,domains").eq("chart_id", chartId).limit(1);
  return { embed: ((data ?? [])[0] as Embed) ?? null, error: reason(error) };
}
export async function putEmbed(chartId: string, data: EmbedData, code: string, rule: Rule, exists: boolean): Promise<{ embed: Embed | null; error: SaveError }> {
  const now = new Date().toISOString(), change = { data, live: true, published_at: now, ...rule };
  const update = () => sb.from("glance_embeds").update(change).eq("chart_id", chartId).select("code").limit(1);
  if (!exists) {
    const { error } = await sb.from("glance_embeds").insert({ code, chart_id: chartId, ...change });
    if (!error) return { embed: { code, chart_id: chartId, ...change }, error: "" };
    if (error.code !== "23505") return { embed: null, error: reason(error) }; // 23505: 다른 기기에서 먼저 게시함 → 그 주소를 이어 쓴다
  }
  const { data: rows, error } = await update();
  const kept = rows?.[0]?.code as string | undefined;
  return kept ? { embed: { code: kept, chart_id: chartId, ...change }, error: "" } : { embed: null, error: reason(error) || "network" };
}
export async function stopEmbed(chartId: string): Promise<SaveError> {
  return reason((await sb.from("glance_embeds").update({ live: false }).eq("chart_id", chartId)).error);
}
/** 지운 차트를 되돌릴 때 붙여 둔 코드도 그대로 살린다 */
export async function restoreEmbed(e: Embed): Promise<SaveError> {
  return reason((await sb.from("glance_embeds").insert(e)).error);
}
export async function setRule(chartId: string, rule: Rule): Promise<SaveError> {
  return reason((await sb.from("glance_embeds").update(rule).eq("chart_id", chartId)).error);
}
export type ViewStats = { total: number; days: { day: string; n: number }[]; hosts: { host: string; n: number }[] };
export async function fetchStats(code: string): Promise<ViewStats | null> {
  const { data, error } = await sb.rpc("glance_stats", { p_code: code });
  return error ? null : (data as ViewStats);
}
/** '나만' 차트를 주인이 직접 열 때. 내 것이 아니면 DB가 주지 않는다. */
export async function fetchPrivate(code: string): Promise<EmbedData | null> {
  const { data } = await sb.from("glance_embeds").select("data").eq("code", code).eq("live", true).limit(1);
  return ((data ?? [])[0]?.data as EmbedData) ?? null;
}
