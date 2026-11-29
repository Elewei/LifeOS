export * from "./domain";

/** 本地时区的 YYYY-MM-DD（不用 toISOString，避免时区漂移） */
export function localDay(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** 本地时区的 YYYY-MM */
export function localMonth(date: Date = new Date()): string {
  return localDay(date).slice(0, 7);
}

/** 某月的第一天，本地时区 */
export function firstDayOfMonth(month: string): string {
  return `${month}-01`;
}

/** 月份偏移：month "2026-11" + delta(-6..6) → "2026-05" */
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** 金额：分 ↔ 元（SQLite 存整数分，展示用元） */
export const yuanToCents = (yuan: number): number => Math.round(yuan * 100);
export const centsToYuan = (cents: number): number => cents / 100;
