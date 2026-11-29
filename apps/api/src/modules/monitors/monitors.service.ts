import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";

export type MonitorSignal = "buy" | "watch" | "high" | "none" | "empty";

export interface MonitorAdvice {
  signal: MonitorSignal;
  label: string;
  reason: string;
  trend: "up" | "down" | "flat" | "unknown";
}

export interface AssessInput {
  rule: string;
  targetValue: number | null;
  unit?: string | null;
  /** 按时间升序的样本值 */
  valuesAsc: number[];
}

const HISTORY_WINDOW_DAYS = 90;
/** 近 90 天分位 ≤ 30% 视为"接近低位"（未达目标价时给观望提示） */
const LOW_PERCENTILE = 0.3;

/** 买入建议判定：目标价优先，历史分位与趋势作为补充语境 */
export function assessMonitor(input: AssessInput): MonitorAdvice {
  const { rule, targetValue, valuesAsc } = input;
  const trend = trendOf(valuesAsc);

  if (valuesAsc.length === 0) {
    return { signal: "empty", label: "暂无数据", reason: "先记录或采集一个数据点", trend };
  }
  const current = valuesAsc[valuesAsc.length - 1] as number;
  if (targetValue == null) {
    return { signal: "none", label: "未设目标", reason: "设置目标价后才会给出买入建议", trend };
  }

  // 目标价是主判据
  const hitTarget = rule === "above" ? current >= targetValue : current <= targetValue;
  if (hitTarget) {
    const diff = Math.abs(current - targetValue);
    const where = rule === "above" ? "已高于" : "已低于";
    return {
      signal: "buy",
      label: "建议买入",
      reason: `${where}目标价 ${targetValue}（差 ${round2(diff)}）`,
      trend,
    };
  }

  // 未达目标价：看当前值在近 90 天的分位
  const window = valuesAsc.slice(-200); // 分位样本量足够即可
  const percentile = percentileOf(window, current);
  const belowTargetPct = targetValue ? round2(((targetValue - current) / targetValue) * 100) : 0;

  if (rule === "below" && percentile <= LOW_PERCENTILE) {
    return {
      signal: "watch",
      label: "观望 · 接近低位",
      reason: `未到目标价，但处于近 90 天 ${Math.round(percentile * 100)}% 低分位（距目标还差 ${belowTargetPct}%）`,
      trend,
    };
  }
  if (rule === "above" && percentile >= 1 - LOW_PERCENTILE) {
    return {
      signal: "watch",
      label: "观望 · 接近高位",
      reason: `未到目标值，但处于近 90 天 ${Math.round(percentile * 100)}% 高分位（距目标还差 ${belowTargetPct}%）`,
      trend,
    };
  }
  return {
    signal: "high",
    label: rule === "below" ? "价格偏高" : "尚有距离",
    reason: `距目标价还有 ${belowTargetPct}%，分位 ${Math.round(percentile * 100)}%`,
    trend,
  };
}

/** 近 7 个点：后一半均值与前一半均值比较 */
function trendOf(valuesAsc: number[]): MonitorAdvice["trend"] {
  if (valuesAsc.length < 6) return "unknown";
  const tail = valuesAsc.slice(-6);
  const prevAvg = avg(tail.slice(0, 3));
  const lastAvg = avg(tail.slice(3));
  const delta = (lastAvg - prevAvg) / (prevAvg || 1);
  if (Math.abs(delta) < 0.01) return "flat";
  return delta > 0 ? "up" : "down";
}

function percentileOf(values: number[], v: number): number {
  if (values.length <= 1) return 0.5;
  const below = values.filter((x) => x <= v).length;
  return below / values.length;
}

const avg = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / (xs.length || 1);
const round2 = (n: number) => Math.round(n * 100) / 100;

@Injectable()
export class MonitorsService {
  private readonly logger = new Logger(MonitorsService.name);
  constructor(private readonly db: PrismaService) {}

  /** 某监控项按时间升序的样本值（近 HISTORY_WINDOW_DAYS 天） */
  async valuesAsc(itemId: number): Promise<number[]> {
    const since = new Date(Date.now() - HISTORY_WINDOW_DAYS * 86400_000);
    const rows = await this.db.monitorSample.findMany({
      where: { itemId, takenAt: { gte: since } },
      orderBy: { takenAt: "asc" },
      select: { value: true },
    });
    return rows.map((r) => r.value);
  }

  async assessItem(item: { id: number; rule: string; targetValue: number | null; unit?: string | null }): Promise<MonitorAdvice> {
    return assessMonitor({
      rule: item.rule,
      targetValue: item.targetValue,
      unit: item.unit,
      valuesAsc: await this.valuesAsc(item.id),
    });
  }

  /** 今日仪表盘用：所有建议买入的监控项 */
  async buyAlerts(): Promise<{ id: number; name: string; emoji: string; value: number; targetValue: number; unit?: string | null; reason: string }[]> {
    const items = await this.db.monitorItem.findMany({ where: { status: "active" } });
    const alerts = [];
    for (const item of items) {
      const values = await this.valuesAsc(item.id);
      const advice = assessMonitor({ rule: item.rule, targetValue: item.targetValue, valuesAsc: values });
      if (advice.signal !== "buy") continue;
      alerts.push({
        id: item.id,
        name: item.name,
        emoji: item.emoji,
        value: values[values.length - 1] as number,
        targetValue: item.targetValue as number,
        unit: item.unit,
        reason: advice.reason,
      });
    }
    return alerts;
  }

  /**
   * 抓取一次 url 型监控项并落一个 auto 样本。
   * 返回样本值；失败抛错（由调用方记录 lastError）。
   */
  async fetchOnce(itemId: number): Promise<number> {
    const item = await this.db.monitorItem.findUniqueOrThrow({ where: { id: itemId } });
    if (item.source !== "url" || !item.fetchUrl) throw new Error("该监控项没有配置抓取地址");

    const headers: Record<string, string> = {};
    for (const line of (item.fetchHeaders ?? "").split(/\r?\n/)) {
      const idx = line.indexOf(":");
      if (idx > 0) {
        const key = line.slice(0, idx).trim();
        const val = line.slice(idx + 1).trim();
        if (key && val) headers[key] = val;
      }
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
    let payload: unknown;
    try {
      const res = await fetch(item.fetchUrl, { headers, signal: controller.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      payload = await res.json();
    } finally {
      clearTimeout(timer);
    }

    const value = pickPath(payload, item.fetchPath ?? "");
    if (value == null || Number.isNaN(Number(value))) {
      throw new Error(`取值路径 "${item.fetchPath}" 没有取到数字`);
    }
    const num = Number(value);
    await this.db.monitorSample.create({
      data: { itemId, value: num, source: "auto" },
    });
    await this.db.monitorItem.update({
      where: { id: itemId },
      data: { lastFetchedAt: new Date(), lastError: null },
    });
    return num;
  }

  /** 记录抓取失败原因（调度器调用） */
  async markFetchError(itemId: number, message: string): Promise<void> {
    await this.db.monitorItem.update({
      where: { id: itemId },
      data: { lastFetchedAt: new Date(), lastError: message.slice(0, 300) },
    }).catch(() => undefined);
  }

  /** 到期的 url 型监控项 */
  async dueItems(): Promise<{ id: number }[]> {
    const items = await this.db.monitorItem.findMany({
      where: { status: "active", source: "url", fetchUrl: { not: null } },
      select: { id: true, intervalMin: true, lastFetchedAt: true },
    });
    const now = Date.now();
    return items
      .filter((i) => !i.lastFetchedAt || now - i.lastFetchedAt.getTime() >= i.intervalMin * 60_000)
      .map((i) => ({ id: i.id }));
  }
}

/** 按点路径取 JSON 值："data.list.0.price"；段为数字时按数组下标 */
export function pickPath(payload: unknown, path: string): unknown {
  let cur: unknown = payload;
  for (const seg of path.split(".").filter(Boolean)) {
    if (cur == null) return undefined;
    if (Array.isArray(cur) && /^\d+$/.test(seg)) {
      cur = cur[Number(seg)];
      continue;
    }
    if (typeof cur === "object") {
      cur = (cur as Record<string, unknown>)[seg];
      continue;
    }
    return undefined;
  }
  return cur;
}
