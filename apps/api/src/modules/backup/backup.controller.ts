import { Body, Controller, Get, Injectable, Logger, Post } from "@nestjs/common";
import { Interval } from "@nestjs/schedule";
import { promises as fs } from "node:fs";
import * as path from "node:path";
import { z } from "zod";
import { PrismaService } from "../../prisma/prisma.service";
import { ZodPipe } from "../../common/zod.pipe";

/** 备份文件里 data 字段的完整表清单（新增表必须同步这里，否则会漏备份） */
const TABLES = [
  "tasks",
  "habits",
  "habitChecks",
  "ledgerEntries",
  "diaryEntries",
  "goals",
  "notes",
  "projects",
  "renewals",
  "leads",
  "monitorItems",
  "monitorSamples",
  "reflections",
  "healthLogs",
  "healthSources",
  "contacts",
  "contactInteractions",
] as const;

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
    healthLogs: z.array(z.record(z.unknown())).default([]),
    healthSources: z.array(z.record(z.unknown())).default([]),
    contacts: z.array(z.record(z.unknown())).default([]),
    contactInteractions: z.array(z.record(z.unknown())).default([]),
  }),
});

const SettingDto = z.object({
  dir: z.string().trim().max(500).nullish(),
  enabled: z.boolean().optional(),
  keepCount: z.number().int().min(1).max(365).optional(),
});

/** 定时自动备份：每 30 分钟看一眼，当天只跑一次 */
const TICK_MS = 30 * 60 * 1000;

@Injectable()
export class BackupService {
  private readonly logger = new Logger(BackupService.name);
  private running = false;

  constructor(private readonly db: PrismaService) {}

  /** 全量导出：单 JSON，含全部业务表。字段名与 Prisma 一致，可直接回灌。 */
  async exportAll() {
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
      healthLogs: await this.db.healthLog.findMany(),
      healthSources: await this.db.healthSource.findMany(),
      contacts: await this.db.contact.findMany(),
      contactInteractions: await this.db.contactInteraction.findMany(),
    };
    return {
      schemaVersion: 2,
      exportedAt: new Date().toISOString(),
      app: "LifeOS",
      tables: TABLES,
      data,
    };
  }

  /** 设置单行（没有则建默认行） */
  async setting() {
    const current = await this.db.backupSetting.findFirst();
    if (current) return current;
    return this.db.backupSetting.create({ data: {} });
  }

  async updateSetting(dto: z.infer<typeof SettingDto>) {
    const current = await this.setting();
    return this.db.backupSetting.update({ where: { id: current.id }, data: dto });
  }

  /** 写一份备份到磁盘，并按 keepCount 清理旧文件 */
  async writeToDisk(dir: string, keepCount: number) {
    const payload = await this.exportAll();
    await fs.mkdir(dir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    const filePath = path.join(dir, `lifeos-backup-${stamp}.json`);
    await fs.writeFile(filePath, JSON.stringify(payload, null, 2), "utf8");

    const files = (await fs.readdir(dir))
      .filter((f) => /^lifeos-backup-.*\.json$/.test(f))
      .sort()
      .reverse();
    for (const old of files.slice(keepCount)) {
      await fs.unlink(path.join(dir, old)).catch(() => undefined);
    }

    const setting = await this.setting();
    await this.db.backupSetting.update({
      where: { id: setting.id },
      data: { lastRunAt: new Date(), lastError: null, lastFilePath: filePath },
    });
    return { filePath, kept: Math.min(files.length, keepCount) };
  }

  /** 当天是否还没自动备份过 */
  async dueToday(): Promise<boolean> {
    const s = await this.setting();
    if (!s.enabled || !s.dir) return false;
    if (!s.lastRunAt) return true;
    return s.lastRunAt.toISOString().slice(0, 10) !== new Date().toISOString().slice(0, 10);
  }

  /** 执行一次自动备份；失败原因落到 lastError */
  async runAuto(): Promise<void> {
    const s = await this.setting();
    if (!s.dir) return;
    try {
      const { filePath } = await this.writeToDisk(s.dir, s.keepCount);
      this.logger.log(`auto backup written: ${filePath}`);
    } catch (e) {
      const message = e instanceof Error ? e.message : "备份失败";
      await this.db.backupSetting
        .update({ where: { id: s.id }, data: { lastError: message.slice(0, 300) } })
        .catch(() => undefined);
      this.logger.warn(`auto backup failed: ${message}`);
    }
  }

  /** 每 30 分钟巡检；当天只跑一次 */
  @Interval(TICK_MS)
  async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      if (!(await this.dueToday())) return;
      await this.runAuto();
    } finally {
      this.running = false;
    }
  }
}

@Controller("backup")
export class BackupController {
  constructor(
    private readonly db: PrismaService,
    private readonly service: BackupService,
  ) {}

  /** 全量导出（前端直接下载） */
  @Get("export")
  export() {
    return this.service.exportAll();
  }

  /** 备份设置（单行） */
  @Get("setting")
  setting() {
    return this.service.setting();
  }

  @Post("setting")
  updateSetting(@Body(new ZodPipe(SettingDto)) dto: z.infer<typeof SettingDto>) {
    return this.service.updateSetting(dto);
  }

  /** 立即备份到设置里的目录 */
  @Post("run")
  async run() {
    const s = await this.service.setting();
    if (!s.dir) return { ok: false, error: "还没有配置备份目录" };
    try {
      const res = await this.service.writeToDisk(s.dir, s.keepCount);
      return { ok: true, ...res };
    } catch (e) {
      const message = e instanceof Error ? e.message : "备份失败";
      await this.db.backupSetting
        .update({ where: { id: s.id }, data: { lastError: message.slice(0, 300) } })
        .catch(() => undefined);
      return { ok: false, error: message };
    }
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
        this.db.healthLog.deleteMany(),
        this.db.healthSource.deleteMany(),
        this.db.contactInteraction.deleteMany(),
        this.db.contact.deleteMany(),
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
    for (const row of data.healthLogs) {
      if (mode === "merge" && (await this.db.healthLog.findUnique({ where: { day: row.day as string } }))) continue;
      await this.db.healthLog.create({ data: row as never });
      inserted++;
    }
    for (const row of data.healthSources) {
      if (mode === "merge" && (await this.db.healthSource.findUnique({ where: { id: row.id as number } }))) continue;
      await this.db.healthSource.create({ data: row as never });
      inserted++;
    }
    // 联系人先于互动记录（互动记录带 contactId 外键）
    for (const row of data.contacts) {
      if (mode === "merge" && (await this.db.contact.findUnique({ where: { id: row.id as number } }))) continue;
      await this.db.contact.create({ data: row as never });
      inserted++;
    }
    for (const row of data.contactInteractions) {
      if (mode === "merge" && (await this.db.contactInteraction.findUnique({ where: { id: row.id as number } }))) continue;
      await this.db.contactInteraction.create({ data: row as never });
      inserted++;
    }

    return { ok: true, mode, inserted };
  }
}
