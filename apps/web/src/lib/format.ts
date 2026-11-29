import { localDay } from "@lifeos/shared";

/** 金额：分 → "1,234.50"；ellipsis 为 true 时不带小数 */
export function money(cents: number, opts?: { sign?: boolean; compact?: boolean }): string {
  const yuan = cents / 100;
  const body = opts?.compact
    ? yuan.toLocaleString("zh-CN", { maximumFractionDigits: yuan % 1 === 0 ? 0 : 2 })
    : yuan.toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const sign = opts?.sign ? (cents > 0 ? "+" : cents < 0 ? "-" : "") : cents < 0 ? "-" : "";
  return `${sign}¥${body.replace("-", "")}`;
}

/** 支出习惯上不带 +/− 前缀，直接 ¥ */
export const yuan = (value: number, compact = true): string =>
  value.toLocaleString("zh-CN", { minimumFractionDigits: compact ? 0 : 2, maximumFractionDigits: 2 });

/** YYYY-MM-DD → "11月29日 周六" */
export function prettyDay(day: string): string {
  const d = new Date(`${day}T00:00:00`);
  const weekdays = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
  return `${d.getMonth() + 1}月${d.getDate()}日 ${weekdays[d.getDay()]}`;
}

/** "2026-11" → "2026年11月" */
export function prettyMonth(month: string): string {
  const [y, m] = month.split("-");
  return `${y}年${Number(m)}月`;
}

/** 距 deadline 的天数描述 */
export function deadlineLabel(deadline: string | null | undefined): { text: string; urgent: boolean } | null {
  if (!deadline) return null;
  const today = localDay();
  const diff = Math.round((new Date(`${deadline}T00:00:00`).getTime() - new Date(`${today}T00:00:00`).getTime()) / 86400_000);
  if (diff < 0) return { text: `已过期 ${-diff} 天`, urgent: true };
  if (diff === 0) return { text: "今天到期", urgent: true };
  return { text: `剩 ${diff} 天`, urgent: diff <= 14 };
}

export const todayStr = localDay;
