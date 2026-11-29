import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post } from "@nestjs/common";
import { z } from "zod";
import { PrismaService } from "../../prisma/prisma.service";
import { ZodPipe } from "../../common/zod.pipe";

const CreateProject = z.object({
  name: z.string().trim().min(1, "名称不能为空").max(120),
  status: z.enum(["idea", "active", "paused", "done"]).default("active"),
  nextAction: z.string().trim().max(200).optional(),
  dueDay: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  entryUrl: z.string().trim().max(500).optional(),
  note: z.string().trim().max(1000).optional(),
});

const UpdateProject = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  status: z.enum(["idea", "active", "paused", "done"]).optional(),
  nextAction: z.string().trim().max(200).nullish(),
  dueDay: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish(),
  entryUrl: z.string().trim().max(500).nullish(),
  note: z.string().trim().max(1000).nullish(),
});

/** 项目状态字典序不符合业务顺序，按秩排 */
const STATUS_RANK: Record<string, number> = { active: 0, idea: 1, paused: 2, done: 3 };

@Controller("projects")
export class ProjectsController {
  constructor(private readonly db: PrismaService) {}

  /** 项目档案 + 每个项目：未完成任务数 / 累计收支（按项目收支，调研报告 §6.2-1） */
  @Get()
  async list() {
    const projects = await this.db.project.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        tasks: { where: { doneAt: null }, select: { id: true } },
        ledgerEntries: { select: { kind: true, cents: true } },
      },
    });
    return projects
      .map((p) => {
        const income = p.ledgerEntries.filter((e) => e.kind === "income").reduce((s, e) => s + e.cents, 0);
        const expense = p.ledgerEntries.filter((e) => e.kind === "expense").reduce((s, e) => s + e.cents, 0);
        return {
          id: p.id,
          name: p.name,
          status: p.status,
          nextAction: p.nextAction,
          dueDay: p.dueDay,
          entryUrl: p.entryUrl,
          note: p.note,
          openTaskCount: p.tasks.length,
          incomeYuan: income / 100,
          expenseYuan: expense / 100,
          profitYuan: (income - expense) / 100,
        };
      })
      .sort((a, b) => (STATUS_RANK[a.status] ?? 9) - (STATUS_RANK[b.status] ?? 9) || b.id - a.id);
  }

  /** 单项目详情：任务与账单列表 */
  @Get(":id")
  async detail(@Param("id", ParseIntPipe) id: number) {
    const project = await this.db.project.findUniqueOrThrow({ where: { id } });
    const [tasks, entries] = await Promise.all([
      this.db.task.findMany({ where: { projectId: id }, orderBy: { createdAt: "desc" }, take: 100 }),
      this.db.ledgerEntry.findMany({ where: { projectId: id }, orderBy: { spentOn: "desc" }, take: 100 }),
    ]);
    return { project, tasks, entries };
  }

  @Post()
  create(@Body(new ZodPipe(CreateProject)) dto: z.infer<typeof CreateProject>) {
    return this.db.project.create({ data: dto });
  }

  @Patch(":id")
  async update(@Param("id", ParseIntPipe) id: number, @Body(new ZodPipe(UpdateProject)) dto: z.infer<typeof UpdateProject>) {
    await this.db.project.update({ where: { id }, data: dto });
    return this.db.project.findUniqueOrThrow({ where: { id } });
  }

  @Delete(":id")
  async remove(@Param("id", ParseIntPipe) id: number) {
    // 任务与账单上的 projectId 置空（保留记录），再删项目
    await this.db.task.updateMany({ where: { projectId: id }, data: { projectId: null } });
    await this.db.ledgerEntry.updateMany({ where: { projectId: id }, data: { projectId: null } });
    await this.db.project.delete({ where: { id } });
    return { ok: true };
  }
}
