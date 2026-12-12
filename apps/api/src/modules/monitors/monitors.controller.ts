import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Query } from "@nestjs/common";
import { z } from "zod";
import { PrismaService } from "../../prisma/prisma.service";
import { ZodPipe } from "../../common/zod.pipe";
import { BUILTIN_SOURCES, isBuiltinKey } from "./builtin-sources";
import { MonitorsService } from "./monitors.service";

const DAY_MS = 86400_000;

const SourceFields = {
  name: z.string().trim().min(1, "名称不能为空").max(60),
  emoji: z.string().max(8).default(""),
  unit: z.string().trim().max(16).nullish(),
  rule: z.enum(["below", "above"]).default("below"),
  targetValue: z.number().positive().max(1e12).nullish(),
  source: z.enum(["manual", "url", "builtin"]).default("manual"),
  fetchUrl: z.string().url("抓取地址必须是合法 URL").nullish(),
  fetchPath: z.string().trim().max(120).nullish(),
  fetchHeaders: z.string().max(2000).nullish(),
  intervalMin: z.number().int().min(15).max(1440).default(60),
  note: z.string().trim().max(500).nullish(),
};

const CreateItem = z.object(SourceFields).superRefine((val, ctx) => {
  if (val.source === "url" && !val.fetchUrl) {
    ctx.addIssue({ code: "custom", path: ["fetchUrl"], message: "填一个返回 JSON 的地址" });
  }
  if (val.source === "builtin" && !isBuiltinKey(val.fetchPath)) {
    ctx.addIssue({ code: "custom", path: ["fetchPath"], message: "选择一个内置信息源" });
  }
});

const UpdateItem = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  emoji: z.string().max(8).optional(),
  unit: z.string().trim().max(16).nullish(),
  rule: z.enum(["below", "above"]).optional(),
  targetValue: z.number().positive().max(1e12).nullish(),
  source: z.enum(["manual", "url", "builtin"]).optional(),
  fetchUrl: z.string().url("抓取地址必须是合法 URL").nullish(),
  fetchPath: z.string().trim().max(120).nullish(),
  fetchHeaders: z.string().max(2000).nullish(),
  intervalMin: z.number().int().min(15).max(1440).optional(),
  status: z.enum(["active", "paused"]).optional(),
  note: z.string().trim().max(500).nullish(),
}).superRefine((val, ctx) => {
  if (val.source === "url" && !val.fetchUrl) {
    ctx.addIssue({ code: "custom", path: ["fetchUrl"], message: "填一个返回 JSON 的地址" });
  }
  if (val.source === "builtin" && !isBuiltinKey(val.fetchPath)) {
    ctx.addIssue({ code: "custom", path: ["fetchPath"], message: "选择一个内置信息源" });
  }
});

/** 手动项不留抓取配置；内置项只留信息源 key，每天采一次。 */
function applySource<T extends { source?: string; fetchUrl?: string | null; fetchPath?: string | null; fetchHeaders?: string | null; intervalMin?: number }>(dto: T): T {
  if (dto.source === "manual") return { ...dto, fetchUrl: null, fetchPath: null, fetchHeaders: null };
  if (dto.source === "builtin") return { ...dto, fetchUrl: null, fetchHeaders: null, intervalMin: 1440 };
  if (dto.source === "url") return { ...dto, fetchPath: dto.fetchPath ?? null };
  return dto;
}

@Controller("monitors")
export class MonitorsController {
  constructor(
    private readonly db: PrismaService,
    private readonly monitors: MonitorsService,
  ) {}

  /** 监控项列表：当前值 + 近 30 点迷你走势 + 买入建议 */
  @Get()
  async list() {
    const items = await this.db.monitorItem.findMany({
      orderBy: [{ status: "asc" }, { id: "desc" }],
      include: { samples: { orderBy: { takenAt: "desc" }, take: 30, select: { value: true, takenAt: true } } },
    });
    return Promise.all(
      items.map(async (item) => {
        const advice = await this.monitors.assessItem(item);
        return {
          id: item.id,
          name: item.name,
          emoji: item.emoji,
          unit: item.unit,
          rule: item.rule,
          targetValue: item.targetValue,
          source: item.source,
          fetchUrl: item.fetchUrl,
          fetchPath: item.fetchPath,
          fetchHeaders: item.fetchHeaders,
          intervalMin: item.intervalMin,
          status: item.status,
          lastFetchedAt: item.lastFetchedAt,
          lastError: item.lastError,
          note: item.note,
          currentValue: (item.samples[0]?.value ?? null) as number | null,
          lastRecordAt: (item.samples[0]?.takenAt ?? null) as Date | null,
          spark: item.samples.map((s) => ({ value: s.value, takenAt: s.takenAt })).reverse(),
          advice,
        };
      }),
    );
  }

  /** 可选的内置信息源。前端用这份清单，不自己写死地址。 */
  @Get("builtins")
  builtins() {
    return BUILTIN_SOURCES;
  }

  @Post()
  create(@Body(new ZodPipe(CreateItem)) dto: z.infer<typeof CreateItem>) {
    return this.db.monitorItem.create({ data: applySource(dto) });
  }

  @Patch(":id")
  async update(@Param("id", ParseIntPipe) id: number, @Body(new ZodPipe(UpdateItem)) dto: z.infer<typeof UpdateItem>) {
    await this.db.monitorItem.update({ where: { id }, data: applySource(dto) });
    return this.db.monitorItem.findUniqueOrThrow({ where: { id } });
  }

  @Delete(":id")
  async remove(@Param("id", ParseIntPipe) id: number) {
    await this.db.monitorItem.delete({ where: { id } }); // 样本级联删除
    return { ok: true };
  }

  /** 手动记录一个数据点（也可由外部脚本推送到此接口） */
  @Post(":id/samples")
  async addSample(
    @Param("id", ParseIntPipe) id: number,
    @Body(new ZodPipe(z.object({ value: z.number().finite(), memo: z.string().trim().max(200).optional() }))) body: { value: number; memo?: string },
  ) {
    return this.db.monitorSample.create({
      data: { itemId: id, value: body.value, memo: body.memo, source: "manual" },
    });
  }

  @Delete(":id/samples/:sid")
  async removeSample(@Param("id", ParseIntPipe) id: number, @Param("sid", ParseIntPipe) sid: number) {
    await this.db.monitorSample.delete({ where: { id: sid, itemId: id } });
    return { ok: true };
  }

  /** 历史明细：days 窗口内的样本（升序）+ 统计 */
  @Get(":id/history")
  async history(@Param("id", ParseIntPipe) id: number, @Query("days") days?: string) {
    const windowDays = Math.min(Math.max(Number(days ?? 90), 7), 365);
    const since = new Date(Date.now() - windowDays * DAY_MS);
    const samples = await this.db.monitorSample.findMany({
      where: { itemId: id, takenAt: { gte: since } },
      orderBy: { takenAt: "asc" },
    });
    const values = samples.map((s) => s.value);
    const item = await this.db.monitorItem.findUniqueOrThrow({ where: { id } });
    return {
      samples,
      stats: {
        count: samples.length,
        current: (values[values.length - 1] ?? null) as number | null,
        min: values.length ? Math.min(...values) : null,
        max: values.length ? Math.max(...values) : null,
        avg: values.length ? Math.round((values.reduce((s, v) => s + v, 0) / values.length) * 100) / 100 : null,
      },
      advice: await this.monitors.assessItem(item),
    };
  }

  /** 立即采集一次（url 型） */
  @Post(":id/fetch")
  async fetchNow(@Param("id", ParseIntPipe) id: number) {
    try {
      const { value, reused } = await this.monitors.fetchOnce(id);
      return { ok: true, value, reused };
    } catch (e) {
      const message = e instanceof Error ? e.message : "采集失败";
      await this.monitors.markFetchError(id, message);
      return { ok: false, error: message };
    }
  }
}
