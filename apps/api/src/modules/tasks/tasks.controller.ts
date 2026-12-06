import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Query } from "@nestjs/common";
import { z } from "zod";
import { isRealDay } from "@lifeos/shared";
import { TASK_PRIORITIES } from "@lifeos/shared";
import { PrismaService } from "../../prisma/prisma.service";
import { ZodPipe } from "../../common/zod.pipe";

const CreateTask = z.object({
  title: z.string().trim().min(1, "标题不能为空").max(200),
  notes: z.string().max(2000).optional(),
  priority: z.enum(TASK_PRIORITIES).default("normal"),
  tag: z.string().trim().max(20).optional(),
  dueDay: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "日期格式应为 YYYY-MM-DD").refine(isRealDay, "日期不存在").optional(),
  projectId: z.number().int().positive().nullish(),
});

const UpdateTask = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  notes: z.string().max(2000).nullish(),
  priority: z.enum(TASK_PRIORITIES).optional(),
  tag: z.string().trim().max(20).nullish(),
  dueDay: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isRealDay, "日期不存在").nullish(),
  projectId: z.number().int().positive().nullish(),
});

const PRIORITY_RANK: Record<string, number> = { high: 0, normal: 1, low: 2 };

/** 字符串优先级在 SQLite 里是字典序（normal < high），按业务秩排 */
function byPriority(a: { priority: string }, b: { priority: string }): number {
  return (PRIORITY_RANK[a.priority] ?? 9) - (PRIORITY_RANK[b.priority] ?? 9);
}

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

/** 本地时区当天的 YYYY-MM-DD */
function localDay(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** "2026-11" → 该月最后一天的 YYYY-MM-DD */
function monthEnd(month: string): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const last = new Date(y, m, 0);
  return `${y}-${String(m).padStart(2, "0")}-${String(last.getDate()).padStart(2, "0")}`;
}

@Controller("tasks")
export class TasksController {
  constructor(private readonly db: PrismaService) {}

  /** view=open 未完成 / done 已完成 / all 全部（默认未完成在前）；projectId 可按项目筛 */
  @Get()
  async list(@Query("view") view?: string, @Query("tag") tag?: string, @Query("projectId") projectId?: string) {
    const where = {
      ...(view === "open" ? { doneAt: null } : {}),
      ...(view === "done" ? { NOT: { doneAt: null } } : {}),
      ...(tag ? { tag } : {}),
      ...(projectId === "none" ? { projectId: null } : projectId ? { projectId: Number(projectId) } : {}),
    };
    const rows = await this.db.task.findMany({
      where,
      orderBy: [{ doneAt: "asc" }, { createdAt: "desc" }],
      include: { project: { select: { id: true, name: true } } },
      take: 500,
    });
    return rows.sort((a, b) => {
      const doneDiff = Number(Boolean(a.doneAt)) - Number(Boolean(b.doneAt));
      return doneDiff || byPriority(a, b) || b.createdAt.getTime() - a.createdAt.getTime();
    });
  }

  @Post()
  create(@Body(new ZodPipe(CreateTask)) dto: z.infer<typeof CreateTask>) {
    return this.db.task.create({ data: dto, include: { project: { select: { id: true, name: true } } } });
  }

  /**
   * 日历月视图：本月设置了 dueDay 的任务（含已完成）+ 全部仍未完成的逾期任务。
   * 前端按 dueDay 分组铺到月历上；逾期的单独出"批量顺延"横幅。
   */
  @Get("calendar")
  async calendar(@Query("month") month?: string) {
    const m = month && MONTH_RE.test(month) ? month : localDay().slice(0, 7);
    const start = `${m}-01`;
    const end = monthEnd(m);
    const today = localDay();
    const rows = await this.db.task.findMany({
      where: {
        OR: [
          { dueDay: { gte: start, lte: end } },
          { dueDay: { lt: start }, doneAt: null },
        ],
      },
      orderBy: [{ dueDay: "asc" }, { createdAt: "desc" }],
      include: { project: { select: { id: true, name: true } } },
      take: 500,
    });
    return {
      month: m,
      today,
      bounds: { start, end },
      tasks: rows,
      overdueOpen: rows.filter((t) => t.dueDay && t.dueDay < today && !t.doneAt),
    };
  }

  /** 逾期任务一键顺延到指定日（默认今天），只动未完成的 */
  @Post("postpone-overdue")
  async postponeOverdue(@Body(new ZodPipe(z.object({ toDay: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isRealDay, "日期不存在").optional() }))) dto: { toDay?: string }) {
    const toDay = dto.toDay ?? localDay();
    const res = await this.db.task.updateMany({
      where: { doneAt: null, dueDay: { lt: toDay, not: null } },
      data: { dueDay: toDay },
    });
    return { moved: res.count, toDay };
  }

  @Patch(":id")
  async update(@Param("id", ParseIntPipe) id: number, @Body(new ZodPipe(UpdateTask)) dto: z.infer<typeof UpdateTask>) {
    await this.db.task.update({ where: { id }, data: dto });
    return this.db.task.findUniqueOrThrow({ where: { id }, include: { project: { select: { id: true, name: true } } } });
  }

  /** 勾选完成 / 撤回重开 */
  @Post(":id/toggle")
  async toggle(@Param("id", ParseIntPipe) id: number) {
    const task = await this.db.task.findUniqueOrThrow({ where: { id } });
    const updated = await this.db.task.update({
      where: { id },
      data: { doneAt: task.doneAt ? null : new Date() },
    });
    return { id: updated.id, doneAt: updated.doneAt };
  }

  @Delete(":id")
  async remove(@Param("id", ParseIntPipe) id: number) {
    await this.db.task.delete({ where: { id } });
    return { ok: true };
  }

  /** 标签汇总（前端筛选下拉用） */
  @Get("tags")
  async tags() {
    const rows = await this.db.task.findMany({
      where: { tag: { not: null } },
      distinct: ["tag"],
      select: { tag: true },
    });
    return rows.map((r) => r.tag).filter((t): t is string => Boolean(t));
  }
}
