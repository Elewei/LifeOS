import { Body, Controller, Get, Param, Post, Query } from "@nestjs/common";
import { z } from "zod";
import { PrismaService } from "../../prisma/prisma.service";
import { ZodPipe } from "../../common/zod.pipe";
import { MonitorsService } from "../monitors/monitors.service";

const WEEK_RE = /^\d{4}-W\d{2}$/;
const MONTH_RE = /^\d{4}-\d{2}$/;

const ReflectionDto = z.object({
  periodKey: z.string().regex(/^(?:\d{4}-W\d{2}|\d{4}-\d{2})$/),
  kind: z.enum(["weekly", "monthly"]),
  content: z.string().min(1).max(20000),
});

/** 本地时区当天的 YYYY-MM-DD */
function localDay(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function localMonth(d: Date = new Date()): string {
  return localDay(d).slice(0, 7);
}

/** ISO 周键："2026-W48" */
function weekKeyOf(day: string): string {
  const d = new Date(`${day}T00:00:00`);
  const target = new Date(d.valueOf());
  const dayNr = (d.getDay() + 6) % 7;
  target.setDate(target.getDate() - dayNr + 3); // 周四决定所属周
  const firstThursday = new Date(target.getFullYear(), 0, 4);
  const diff = target.valueOf() - firstThursday.valueOf();
  const week = 1 + Math.round(diff / (7 * 86400_000));
  return `${target.getFullYear()}-W${String(week).padStart(2, "0")}`;
}

/** 当前周期内的 [startDay, endDay]（闭区间，字符串字典序比较） */
function periodBounds(kind: "weekly" | "monthly", periodKey: string): [string, string] {
  if (kind === "monthly") {
    const [y, m] = periodKey.split("-").map(Number) as [number, number];
    const end = new Date(y, m, 0);
    return [`${periodKey}-01`, localDay(end)];
  }
  // weekly：周键 "2026-W48" → 该周周一
  const [yStr, wStr] = periodKey.split("-W");
  const jan4 = new Date(`${yStr}-01-04T00:00:00`);
  const monday = new Date(jan4);
  monday.setDate(jan4.getDate() - ((jan4.getDay() + 6) % 7) + (Number(wStr) - 1) * 7);
  const endD = new Date(monday);
  endD.setDate(monday.getDate() + 6);
  return [localDay(monday), localDay(endD)];
}

/** 周期偏移："2026-11" ±n；"2026-W48" ±n 周 */
function shiftPeriod(kind: "weekly" | "monthly", key: string, delta: number): string {
  if (kind === "monthly") {
    const [y, m] = key.split("-").map(Number) as [number, number];
    const d = new Date(y, m - 1 + delta, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  }
  const [yStr, wStr] = key.split("-W");
  const monday = new Date(`${yStr}-01-04T00:00:00`);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7) + 3);
  monday.setDate(monday.getDate() + (Number(wStr) - 1 + delta) * 7 - 3);
  return weekKeyOf(localDay(monday));
}

@Controller("reports")
export class ReportsController {
  constructor(
    private readonly db: PrismaService,
    private readonly monitors: MonitorsService,
  ) {}

  /**
   * 周期复盘聚合（调研报告 §6.2-4）：
   * 任务完成/逾期、习惯打卡率、收支摘要、笔记积累、监控买入信号 —— 一次请求带齐，人的判断单独存 Reflection。
   */
  @Get()
  async report(
    @Query("kind") kind?: string,
    @Query("period") period?: string,
    @Query("reflectionOnly") reflectionOnly?: string,
  ) {
    const k: "weekly" | "monthly" =
      kind === "monthly" ? "monthly" : kind === "weekly" ? "weekly" : "weekly";
    const refDay = localDay();
    const periodKey =
      period && (k === "monthly" ? MONTH_RE.test(period) : WEEK_RE.test(period))
        ? period
        : k === "monthly"
          ? localMonth()
          : weekKeyOf(refDay);

    if (reflectionOnly === "1") {
      const reflection = await this.db.reflection.findUnique({
        where: { periodKey_kind: { periodKey, kind: k } },
      });
      return { periodKey, kind: k, reflection: reflection ?? null };
    }

    const [startDay, endDay] = periodBounds(k, periodKey);
    const startDt = new Date(`${startDay}T00:00:00`);
    const endDt = new Date(`${endDay}T23:59:59.999`);

    const [tasksDone, tasksCreated, tasksOverdue, habits, entries, notesCount, monitors, healthLogs] = await Promise.all([
      this.db.task.count({ where: { doneAt: { gte: startDt, lte: endDt } } }),
      this.db.task.count({ where: { createdAt: { gte: startDt, lte: endDt } } }),
      this.db.task.count({ where: { doneAt: null, dueDay: { lt: startDay, not: null } } }),
      this.db.habit.findMany({
        where: { archived: false },
        include: { checks: { where: { day: { gte: startDay, lte: endDay } } } },
      }),
      this.db.ledgerEntry.findMany({ where: { spentOn: { gte: startDay, lte: endDay } } }),
      this.db.note.count({ where: { createdAt: { gte: startDt, lte: endDt } } }),
      this.db.monitorItem.findMany({ where: { status: "active" } }),
      this.db.healthLog.findMany({ where: { day: { gte: startDay, lte: endDay } } }),
    ]);

    const habitsRows = habits.map((h) => ({
      name: h.name,
      emoji: h.emoji,
      weekCount: h.checks.length,
    }));
    const habitChecks = habitsRows.reduce((s, h) => s + h.weekCount, 0);

    const incomeCents = entries.filter((e) => e.kind === "income").reduce((s, e) => s + e.cents, 0);
    const expenseCents = entries.filter((e) => e.kind === "expense").reduce((s, e) => s + e.cents, 0);

    // 健康聚合：只统计有记录的字段
    const weights = healthLogs.map((h) => h.weightGrams).filter((g): g is number => g != null);
    const sleeps = healthLogs.map((h) => h.sleepMinutes).filter((m): m is number => m != null);
    const exercises = healthLogs.map((h) => h.exerciseMinutes).filter((m): m is number => m != null);
    const health = {
      loggedDays: healthLogs.length,
      exerciseMinutes: exercises.reduce((s, m) => s + m, 0),
      exerciseDays: exercises.filter((m) => m > 0).length,
      avgSleepMinutes: sleeps.length ? Math.round(sleeps.reduce((s, m) => s + m, 0) / sleeps.length) : null,
      weightStartKg: weights.length ? Math.round(weights[0]! / 10) / 100 : null,
      weightEndKg: weights.length ? Math.round(weights[weights.length - 1]! / 10) / 100 : null,
    };

    const buyAlerts = [];
    for (const m of monitors) {
      const advice = await this.monitors.assessItem(m);
      if (advice.signal !== "buy") continue;
      const values = await this.monitors.valuesAsc(m.id);
      buyAlerts.push({
        id: m.id,
        name: m.name,
        emoji: m.emoji,
        value: values[values.length - 1] ?? null,
        targetValue: m.targetValue,
        unit: m.unit,
        reason: advice.reason,
      });
    }

    const reflection = await this.db.reflection.findUnique({
      where: { periodKey_kind: { periodKey, kind: k } },
    });

    return {
      periodKey,
      kind: k,
      bounds: { start: startDay, end: endDay },
      tasks: { done: tasksDone, created: tasksCreated, overdue: tasksOverdue },
      habits: { checkCount: habitChecks, items: habitsRows },
      ledger: {
        incomeYuan: incomeCents / 100,
        expenseYuan: expenseCents / 100,
        balanceYuan: (incomeCents - expenseCents) / 100,
      },
      notes: { created: notesCount },
      health,
      monitors: { buyAlerts },
      reflection: reflection ?? null,
    };
  }

  /** 保存人的复盘判断（一个周期一篇，可覆盖更新） */
  @Post("reflection")
  async saveReflection(@Body(new ZodPipe(ReflectionDto)) dto: z.infer<typeof ReflectionDto>) {
    const existing = await this.db.reflection.findUnique({
      where: { periodKey_kind: { periodKey: dto.periodKey, kind: dto.kind } },
    });
    if (existing) {
      await this.db.reflection.update({ where: { id: existing.id }, data: { content: dto.content } });
    } else {
      await this.db.reflection.create({ data: dto });
    }
    return { ok: true, periodKey: dto.periodKey, kind: dto.kind };
  }

  /** 可选：列出有复盘记录的周期 */
  @Get("reflections")
  list() {
    return this.db.reflection.findMany({ orderBy: { periodKey: "desc" }, take: 52 });
  }
}
