import { Controller, Get } from "@nestjs/common";
import { HEALTH_GOALS, centsToYuan, dayDiff, daysToBirthday, firstDayOfMonth, localDay, localMonth } from "@lifeos/shared";
import { PrismaService } from "../../prisma/prisma.service";
import { MonitorsService } from "../monitors/monitors.service";

/** 今日仪表盘：一次请求拿齐首页全部数据 */
@Controller("overview")
export class OverviewController {
  constructor(
    private readonly db: PrismaService,
    private readonly monitors: MonitorsService,
  ) {}

  @Get("today")
  async today() {
    const today = localDay();
    const month = localMonth();
    const todayStart = new Date(`${today}T00:00:00`);
    const weekStart = mondayOf(today);

    const [openTasksRaw, doneToday, overdueCount, habits, monthEntries, todayEntries, latestDiary, activeGoals, monitorAlerts, monitorActive, expiringRenewals, inboxNotes, activeProjects, todayHealth, weekHealth] =
      await Promise.all([
        this.db.task.findMany({
          where: { doneAt: null },
          orderBy: { createdAt: "desc" },
          take: 40,
        }),
        this.db.task.count({ where: { doneAt: { gte: todayStart } } }),
        this.db.task.count({ where: { doneAt: null, dueDay: { lt: today, not: null } } }),
        this.db.habit.findMany({
          where: { archived: false },
          orderBy: [{ sortOrder: "asc" }, { id: "desc" }],
          include: { checks: { where: { day: { gte: today } } } },
        }),
        this.db.ledgerEntry.findMany({ where: { spentOn: { gte: firstDayOfMonth(month), lt: monthEnd(month) } } }),
        this.db.ledgerEntry.findMany({ where: { spentOn: today } }),
        this.db.diaryEntry.findFirst({ orderBy: [{ day: "desc" }, { id: "desc" }] }),
        this.db.goal.findMany({ where: { stage: "active" }, orderBy: { id: "desc" } }),
        this.monitors.buyAlerts(),
        this.db.monitorItem.count({ where: { status: "active" } }),
        // LifeOS 补充：到期提醒（30 天窗口）/ 收件箱 / 进行中项目
        this.db.renewal.findMany({ where: { dueDay: { gte: today, lte: lifeDayShift(today, 30) } }, orderBy: { dueDay: "asc" } }),
        this.db.note.count({ where: { inbox: true } }),
        this.db.project.findMany({ where: { status: { in: ["active", "idea"] } }, orderBy: { createdAt: "desc" }, take: 6, select: { id: true, name: true, status: true, nextAction: true } }),
        // 健康：今日一行 + 本周（周一至今）运动累计
        this.db.healthLog.findUnique({ where: { day: today } }),
        this.db.healthLog.findMany({ where: { day: { gte: weekStart, lte: today } }, select: { exerciseMinutes: true } }),
      ]);

    // priority 是字符串，SQLite 字典序不符合业务顺序，按秩排
    const RANK: Record<string, number> = { high: 0, normal: 1, low: 2 };
    const openTasks = openTasksRaw
      .sort(
        (a, b) =>
          (RANK[a.priority] ?? 9) - (RANK[b.priority] ?? 9) || b.createdAt.getTime() - a.createdAt.getTime(),
      )
      .slice(0, 8);

    const openCount = await this.db.task.count({ where: { doneAt: null } });

    const habitItems = habits.map((h) => ({
      id: h.id,
      name: h.name,
      emoji: h.emoji,
      accent: h.accent,
      cadence: h.cadence,
      weeklyGoal: h.weeklyGoal,
      checkedToday: h.checks.length > 0,
    }));
    const habitsDone = habitItems.filter((h) => h.checkedToday).length;

    // 联系人提醒：14 天内生日 + 逾期未联系（与 /contacts/reminders 同一套判定）
    const contactRows = await this.db.contact.findMany({
      include: { interactions: { orderBy: [{ day: "desc" }, { id: "desc" }], take: 1 } },
    });
    const contactBirthdays: { id: number; name: string; daysLeft: number }[] = [];
    const contactOverdue: { id: number; name: string; daysSinceContact: number | null }[] = [];
    for (const c of contactRows) {
      const left = daysToBirthday(c.birthday, today);
      if (left != null && left <= 14) {
        contactBirthdays.push({ id: c.id, name: c.name, daysLeft: left });
      }
      const lastDay = c.interactions[0]?.day ?? c.lastContactDay ?? null;
      const since = lastDay ? dayDiff(lastDay, today) : null;
      if (c.contactFreqDays != null && (since == null || since >= c.contactFreqDays)) {
        contactOverdue.push({ id: c.id, name: c.name, daysSinceContact: since });
      }
    }
    contactBirthdays.sort((a, b) => a.daysLeft - b.daysLeft);
    contactOverdue.sort((a, b) => (b.daysSinceContact ?? 9999) - (a.daysSinceContact ?? 9999));

    return {
      tasks: { openCount, doneToday, overdueCount, topOpen: openTasks },
      habits: { total: habitItems.length, doneToday: habitsDone, items: habitItems },
      ledger: {
        monthExpenseYuan: centsToYuan(sum(monthEntries.filter((e) => e.kind === "expense").map((e) => e.cents))),
        monthIncomeYuan: centsToYuan(sum(monthEntries.filter((e) => e.kind === "income").map((e) => e.cents))),
        todayExpenseYuan: centsToYuan(sum(todayEntries.filter((e) => e.kind === "expense").map((e) => e.cents))),
      },
      diary: latestDiary ? { id: latestDiary.id, day: latestDiary.day, mood: latestDiary.mood, heading: latestDiary.heading, body: latestDiary.body.slice(0, 120) } : null,
      goals: activeGoals.map((g) => ({
        id: g.id,
        title: g.title,
        current: g.progressValue,
        target: g.targetValue,
        unit: g.unit,
        deadline: g.deadline,
        percent: Math.min(100, Math.round((g.progressValue / g.targetValue) * 100)),
      })),
      monitors: { alerts: monitorAlerts, activeCount: monitorActive },
      lifeos: {
        renewalsExpiring: expiringRenewals.map((r) => ({ id: r.id, name: r.name, category: r.category, dueDay: r.dueDay })),
        inboxNotes: inboxNotes,
        projects: activeProjects,
      },
      health: {
        today: todayHealth
          ? {
              weightKg: todayHealth.weightGrams == null ? null : Math.round(todayHealth.weightGrams / 10) / 100,
              exerciseMinutes: todayHealth.exerciseMinutes,
              exerciseKind: todayHealth.exerciseKind,
              sleepMinutes: todayHealth.sleepMinutes,
            }
          : null,
        weekExerciseMinutes: sum(weekHealth.map((h) => h.exerciseMinutes ?? 0)),
        weekExerciseGoal: HEALTH_GOALS.weeklyExerciseMinutes,
        loggedDays: weekHealth.length,
      },
      contacts: {
        birthdays: contactBirthdays,
        overdue: contactOverdue,
      },
    };
  }
}

/** 本地时区该周周一 */
function mondayOf(day: string): string {
  const d = new Date(`${day}T00:00:00`);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}

/** lifeDayShift 依赖：本地时区日期偏移 */
function lifeDayShift(day: string, delta: number): string {
  const d = new Date(`${day}T00:00:00`);
  d.setDate(d.getDate() + delta);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}

function monthEnd(month: string): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const d = new Date(y, m, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}

function sum(values: number[]): number {
  return values.reduce((acc, v) => acc + v, 0);
}
