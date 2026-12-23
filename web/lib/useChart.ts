import { detectColumnTypes, parseTable, prepareChart, rankChartTypes, type ChartModel, type Role } from "./core.ts";
import type { Draft } from "./store";

/** 초안 하나를 읽어 표·열·차트·추천까지 한 번에 계산한다 */
export function analyze(d: Pick<Draft, "text" | "roles" | "dropTotal" | "mergeDuplicates">) {
  const parsed = parseTable(d.text);
  if (!parsed.ok) return { error: parsed.error } as const;
  const table = parsed.table;
  const columns = detectColumnTypes(table);
  const roles: Role[] = d.roles?.length === columns.length ? d.roles : columns.map((c) => c.type);
  const model = prepareChart(table, { roles, dropTotal: d.dropTotal, mergeDuplicates: d.mergeDuplicates });
  return { error: null, table, columns, roles, model, suggestions: model ? rankChartTypes(model) : [] } as const;
}

export const autoTitle = (m: ChartModel) => `${m.xName}별 ${m.series.map((s) => s.name).slice(0, 2).join("·")}`.slice(0, 80);
