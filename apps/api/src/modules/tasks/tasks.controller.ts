import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Query } from "@nestjs/common";
import { z } from "zod";
import { TASK_PRIORITIES } from "@lifeos/shared";
import { PrismaService } from "../../prisma/prisma.service";
import { ZodPipe } from "../../common/zod.pipe";

const CreateTask = z.object({
  title: z.string().trim().min(1, "标题不能为空").max(200),
  notes: z.string().max(2000).optional(),
  priority: z.enum(TASK_PRIORITIES).default("normal"),
  tag: z.string().trim().max(20).optional(),
  dueDay: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "日期格式应为 YYYY-MM-DD").optional(),
});

const UpdateTask = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  notes: z.string().max(2000).nullish(),
  priority: z.enum(TASK_PRIORITIES).optional(),
  tag: z.string().trim().max(20).nullish(),
  dueDay: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish(),
});

const PRIORITY_RANK: Record<string, number> = { high: 0, normal: 1, low: 2 };

/** 字符串优先级在 SQLite 里是字典序（normal < high），按业务秩排 */
function byPriority(a: { priority: string }, b: { priority: string }): number {
  return (PRIORITY_RANK[a.priority] ?? 9) - (PRIORITY_RANK[b.priority] ?? 9);
}

@Controller("tasks")
export class TasksController {
  constructor(private readonly db: PrismaService) {}

  /** view=open 未完成 / done 已完成 / all 全部（默认未完成在前） */
  @Get()
  async list(@Query("view") view?: string, @Query("tag") tag?: string) {
    const where = {
      ...(view === "open" ? { doneAt: null } : {}),
      ...(view === "done" ? { NOT: { doneAt: null } } : {}),
      ...(tag ? { tag } : {}),
    };
    const rows = await this.db.task.findMany({
      where,
      orderBy: [{ doneAt: "asc" }, { createdAt: "desc" }],
      take: 500,
    });
    return rows.sort((a, b) => {
      const doneDiff = Number(Boolean(a.doneAt)) - Number(Boolean(b.doneAt));
      return doneDiff || byPriority(a, b) || b.createdAt.getTime() - a.createdAt.getTime();
    });
  }

  @Post()
  create(@Body(new ZodPipe(CreateTask)) dto: z.infer<typeof CreateTask>) {
    return this.db.task.create({ data: dto });
  }

  @Patch(":id")
  async update(@Param("id", ParseIntPipe) id: number, @Body(new ZodPipe(UpdateTask)) dto: z.infer<typeof UpdateTask>) {
    await this.db.task.update({ where: { id }, data: dto });
    return this.db.task.findUniqueOrThrow({ where: { id } });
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
