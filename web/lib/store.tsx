"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { AxisStart, ChartType, Role, WarnCode } from "./core.ts";

export type Palette = "blue" | "orange" | "purple" | "pink";

export type Draft = {
  id: string | null; // 보관함에서 연 차트면 그 번호
  text: string;
  title: string;
  roles: Role[] | null; // 사용자가 바꾼 열 종류 (없으면 자동 판별)
  dropTotal: boolean;
  mergeDuplicates: boolean;
  split: boolean; // 항목 열이 하나 더 있을 때 그 값마다 나눠 그릴지
  type: ChartType | null; // 사용자가 고른 차트 (없으면 추천 1순위)
  note: string; // 차트 아래 설명·출처
  palette: Palette;
  axis: AxisStart;
  fold: boolean; // 도넛의 작은 조각을 '기타'로 묶을지
  dismissed: Partial<Record<WarnCode, string>>; // 그대로 두기로 한 경고와 이유
};
export type SavedChart = Draft & { id: string; type: ChartType; updatedAt: number };
export type Settings = { theme: "system" | "light" | "dark"; numbers: "short" | "full" };

export const EMPTY: Draft = { id: null, text: "", title: "", roles: null, dropTotal: true, mergeDuplicates: true, split: true, type: null, note: "", palette: "blue", axis: "auto", fold: false, dismissed: {} };
const OLD: Partial<Draft> = { split: false }; // 이 칸이 생기기 전에 저장한 차트는 모양을 바꾸지 않는다
const DEFAULTS: Settings = { theme: "system", numbers: "short" };

type Store = {
  ready: boolean;
  draft: Draft;
  setDraft: (d: Partial<Draft>) => void;
  charts: SavedChart[];
  save: (c: Draft & { type: ChartType }) => boolean;
  remove: (id: string) => void;
  restore: (c: SavedChart) => void;
  clearAll: () => void;
  settings: Settings;
  setSettings: (s: Partial<Settings>) => void;
  toast: (msg: string, action?: { label: string; run: () => void }) => void;
};
const Ctx = createContext<Store | null>(null);
export const useStore = () => { const s = useContext(Ctx); if (!s) throw new Error("StoreProvider 없음"); return s; };

const read = <T,>(k: string, fallback: T): T => {
  try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fallback; } catch { return fallback; }
};
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };

export function StoreProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [draft, setD] = useState<Draft>(EMPTY);
  const [charts, setC] = useState<SavedChart[]>([]);
  const [settings, setS] = useState<Settings>(DEFAULTS);
  const [msg, setMsg] = useState<{ text: string; action?: { label: string; run: () => void } } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    setD({ ...EMPTY, ...OLD, ...read("glance.draft", EMPTY) });
    setC(read<SavedChart[]>("glance.charts", []).map((c) => ({ ...EMPTY, ...OLD, ...c }))); // 예전에 저장한 차트에는 없던 칸을 채운다
    setS({ ...DEFAULTS, ...read("glance.settings", DEFAULTS) });
    setReady(true);
  }, []);
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => write("glance.draft", draft), 250);
    return () => clearTimeout(t);
  }, [draft, ready]);
  useEffect(() => {
    if (!ready) return;
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const apply = () => { document.documentElement.dataset.theme = settings.theme === "system" ? (mq.matches ? "dark" : "light") : settings.theme; };
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [settings.theme, ready]);

  const toast = useCallback((text: string, action?: { label: string; run: () => void }) => {
    clearTimeout(timer.current);
    setMsg({ text, action });
    timer.current = setTimeout(() => setMsg(null), action ? 6000 : 3000);
  }, []);
  const setDraft = useCallback((d: Partial<Draft>) => setD((p) => ({ ...p, ...d })), []);

  const value = useMemo<Store>(() => {
    const put = (next: SavedChart[]) => { const ok = write("glance.charts", next); if (ok) setC(next); return ok; };
    return {
      ready, draft, setDraft, charts, settings, toast,
      save: (c) => {
        const item: SavedChart = { ...c, id: c.id ?? crypto.randomUUID(), updatedAt: Date.now() };
        const ok = put([item, ...charts.filter((x) => x.id !== item.id)]);
        if (ok) { setD(EMPTY); write("glance.draft", EMPTY); }
        return ok;
      },
      remove: (id) => { put(charts.filter((c) => c.id !== id)); },
      restore: (c) => { put([...charts.filter((x) => x.id !== c.id), c].sort((a, b) => b.updatedAt - a.updatedAt)); },
      clearAll: () => { put([]); setD(EMPTY); },
      setSettings: (s) => { const next = { ...settings, ...s }; setS(next); write("glance.settings", next); },
    };
  }, [ready, draft, setDraft, charts, settings, toast]);

  return (
    <Ctx.Provider value={value}>
      {children}
      <div className="toast-area" role="status" aria-live="polite">
        {msg && (
          <div className="toast">
            <span>{msg.text}</span>
            {msg.action && <button onClick={() => { msg.action!.run(); setMsg(null); }}>{msg.action.label}</button>}
          </div>
        )}
      </div>
    </Ctx.Provider>
  );
}
