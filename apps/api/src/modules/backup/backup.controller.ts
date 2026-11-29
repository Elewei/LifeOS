import { Body, Controller, Get, Post } from "@nestjs/common";
import { z } from "zod";
import { PrismaService } from "../../prisma/prisma.service";
import { ZodPipe } from "../../common/zod.pipe";

/**
 * 本地优先数据边界（调研报告 §6.1-5）：
 * 一键导出全量 JSON；恢复支持 replace（清空后写入）或 merge（逐表跳过已存在 id）。
 * 导出文件请放用户自己选择的目录（iCloud Drive / NAS 同步目录均可）。
 */
const RestoreDto = z.object({
  mode: z.enum(["replace", "merge"]).default("merge"),
  data: z.object({
    tasks: z.array(z.record(z.unknown())).default([]),
    habits: z.array(z.record(z.unknown())).default([]),
    habitChecks: z.array(z.record(z.unknown())).default([]),
    ledgerEntries: z.array(z.record(z.unknown())).default([]),
    diaryEntries: z.array(z.record(z.unknown())).default([]),
    goals: z.array(z.record(z.unknown())).default([]),
    notes: z.array(z.record(z.unknown())).default([]),
    projects: z.array(z.record(z.unknown())).default([]),
    renewals: z.array(z.record(z.unknown())).default([]),
    leads: z.array(z.record(z.unknown())).default([]),
    monitorItems: z.array(z.record(z.unknown())).default([]),
    monitorSamples: z.array(z.record(z.unknown())).default([]),
    reflections: z.array(z.record(z.unknown())).default([]),
  }),
});

@Controller("backup")
export class BackupController {
  constructor(private readonly db: PrismaService) {}

  /** 全量导出：单 JSON，含全部业务表。字段名与 Prisma 一致，可直接回灌。 */
  @Get("export")
  async export() {
    const data = {
      tasks: await this.db.task.findMany(),
      habits: await this.db.habit.findMany(),
      habitChecks: await this.db.habitCheck.findMany(),
      ledgerEntries: await this.db.ledgerEntry.findMany(),
      diaryEntries: await this.db.diaryEntry.findMany(),
      goals: await this.db.goal.findMany(),
      notes: await this.db.note.findMany(),
      projects: await this.db.project.findMany(),
      renewals: await this.db.renewal.findMany(),
      leads: await this.db.lead.findMany(),
      monitorItems: await this.db.monitorItem.findMany(),
      monitorSamples: await this.db.monitorSample.findMany(),
      reflections: await this.db.reflection.findMany(),
    };
    return {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      app: "LifeOS",
      data,
    };
  }

  /** 恢复：replace 清空后按导出结构写入；merge 跳过与现有 id 冲突的行。 */
  @Post("restore")
  async restore(@Body(new ZodPipe(RestoreDto)) body: z.infer<typeof RestoreDto>) {
    const { mode, data } = body;
    let inserted = 0;

    if (mode === "replace") {
      // 外键顺序：先删带关联的
      await this.db.$transaction([
        this.db.monitorSample.deleteMany(),
        this.db.monitorItem.deleteMany(),
        this.db.habitCheck.deleteMany(),
        this.db.habit.deleteMany(),
        this.db.ledgerEntry.deleteMany(),
        this.db.task.deleteMany(),
        this.db.project.deleteMany(),
        this.db.diaryEntry.deleteMany(),
        this.db.goal.deleteMany(),
        this.db.note.deleteMany(),
        this.db.renewal.deleteMany(),
        this.db.lead.deleteMany(),
        this.db.reflection.deleteMany(),
      ]);
    }

    // 顺序：projects / habits 先于依赖它们的 task、ledger、lead
    for (const row of data.projects) {
      if (mode === "merge" && (await this.db.project.findUnique({ where: { id: row.id as number } }))) continue;
      await this.db.project.create({ data: row as never });
      inserted++;
    }
    for (const row of data.habits) {
      if (mode === "merge" && (await this.db.habit.findUnique({ where: { id: row.id as number } }))) continue;
      await this.db.habit.create({ data: row as never });
      inserted++;
    }
    for (const row of data.tasks) {
      if (mode === "merge" && (await this.db.task.findUnique({ where: { id: row.id as number } }))) continue;
      await this.db.task.create({ data: row as never });
      inserted++;
    }
    for (const row of data.habitChecks) {
      if (mode === "merge" && (await this.db.habitCheck.findFirst({ where: { habitId: row.habitId as number, day: row.day as string } }))) continue;
      await this.db.habitCheck.create({ data: row as never });
      inserted++;
    }
    for (const row of data.ledgerEntries) {
      if (mode === "merge" && (await this.db.ledgerEntry.findUnique({ where: { id: row.id as number } }))) continue;
      await this.db.ledgerEntry.create({ data: row as never });
      inserted++;
    }
    for (const row of data.diaryEntries) {
      if (mode === "merge" && (await this.db.diaryEntry.findUnique({ where: { id: row.id as number } }))) continue;
      await this.db.diaryEntry.create({ data: row as never });
      inserted++;
    }
    for (const row of data.goals) {
      if (mode === "merge" && (await this.db.goal.findUnique({ where: { id: row.id as number } }))) continue;
      await this.db.goal.create({ data: row as never });
      inserted++;
    }
    for (const row of data.notes) {
      if (mode === "merge" && (await this.db.note.findUnique({ where: { id: row.id as number } }))) continue;
      await this.db.note.create({ data: row as never });
      inserted++;
    }
    for (const row of data.renewals) {
      if (mode === "merge" && (await this.db.renewal.findUnique({ where: { id: row.id as number } }))) continue;
      await this.db.renewal.create({ data: row as never });
      inserted++;
    }
    for (const row of data.leads) {
      if (mode === "merge" && (await this.db.lead.findUnique({ where: { id: row.id as number } }))) continue;
      await this.db.lead.create({ data: row as never });
      inserted++;
    }
    for (const row of data.monitorItems) {
      if (mode === "merge" && (await this.db.monitorItem.findUnique({ where: { id: row.id as number } }))) continue;
      await this.db.monitorItem.create({ data: row as never });
      inserted++;
    }
    for (const row of data.monitorSamples) {
      if (mode === "merge" && (await this.db.monitorSample.findUnique({ where: { id: row.id as number } }))) continue;
      await this.db.monitorSample.create({ data: row as never });
      inserted++;
    }
    for (const row of data.reflections) {
      if (mode === "merge" && (await this.db.reflection.findFirst({ where: { periodKey: row.periodKey as string, kind: row.kind as string } }))) continue;
      await this.db.reflection.create({ data: row as never });
      inserted++;
    }

    return { ok: true, mode, inserted };
  }
}
