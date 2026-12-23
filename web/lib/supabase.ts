// 공용 Supabase(다른 프로젝트와 함께 씀). 주소와 공개 키는 화면에 드러나도 되는 값이고, 내 것만 보이게 막는 일은 DB 규칙(RLS)이 한다.
import { createClient } from "@supabase/supabase-js";
import type { Draft, SavedChart } from "./store.tsx";

export const sb = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || "https://vvnbwfkmjaxgwjfrrbvk.supabase.co",
  process.env.NEXT_PUBLIC_SUPABASE_KEY || "sb_publishable_euxWhCbSijGQmKVjqc5imQ_sxpbcxJ_",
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
