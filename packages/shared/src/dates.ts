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

/** 两个 YYYY-MM-DD 之间的天数差（to - from），字符串日期按本地零点解析 */
export function dayDiff(from: string, to: string): number {
  const a = new Date(`${from}T00:00:00`).getTime();
  const b = new Date(`${to}T00:00:00`).getTime();
  return Math.round((b - a) / 86400_000);
}

/**
 * 距离下一次生日还有几天（忽略年份）。
 * 今天生日返回 0；今年已过则算到明年。无生日返回 null。
 */
export function daysToBirthday(birthday: string | null | undefined, today: string): number | null {
  if (!birthday) return null;
  const [, m, d] = birthday.split("-").map(Number) as [number, number, number];
  const [ty] = today.split("-").map(Number) as [number];
  const todayMs = new Date(`${today}T00:00:00`).getTime();
  let next = new Date(ty, m - 1, d).getTime();
  if (next < todayMs) next = new Date(ty + 1, m - 1, d).getTime();
  return Math.round((next - todayMs) / 86400_000);
}

/**
 * 是否为真实存在的日期。
 * 只校验格式的正则会放过 2026-13-45、2026-02-30 这类不存在的日期，
 * 后续按日期计算会得到错误结果。
 */
export function isRealDay(day: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(y, m - 1, d);
  // 用本地时区回读，避免 toISOString 的 UTC 偏移
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}
