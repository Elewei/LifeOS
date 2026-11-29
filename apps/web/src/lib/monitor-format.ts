/** 监控数值展示：小数按量级自适应（汇率 4 位、价格 2 位） */
export function formatValueOf(v: number): string {
  const digits = Math.abs(v) < 10 ? 4 : 2;
  return v.toLocaleString("zh-CN", { maximumFractionDigits: digits });
}
