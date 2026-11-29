import { Body, Controller, Delete, Get, Param, ParseIntPipe, Put, Post, Query } from "@nestjs/common";
import { z } from "zod";
import { MOODS, localDay } from "@lifeos/shared";
import { PrismaService } from "../../prisma/prisma.service";
import { ZodPipe } from "../../common/zod.pipe";

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-\d{2}$/;

const CreateEntry = z.object({
  day: z.string().regex(DAY_RE).optional(),
  mood: z.enum(MOODS).nullish(),
  heading: z.string().trim().max(120).optional(),
  body: z.string().min(1, "正文不能为空").max(20000),
});

const UpdateEntry = z.object({
  day: z.string().regex(DAY_RE).optional(),
  mood: z.enum(MOODS).nullish(),
  heading: z.string().trim().max(120).nullish(),
  body: z.string().min(1).max(20000).optional(),
});

@Controller("diary")
export class DiaryController {
  constructor(private readonly db: PrismaService) {}

  /** 日记列表：month 过滤某月，否则返回最近 60 篇 */
  @Get()
  list(@Query("month") month?: string) {
    return this.db.diaryEntry.findMany({
      where: month && MONTH_RE.test(month) ? { day: { gte: `${month}-01`, lt: nextMonth(month) } } : {},
      orderBy: [{ day: "desc" }, { id: "desc" }],
      take: 60,
    });
  }

  @Post()
  create(@Body(new ZodPipe(CreateEntry)) dto: z.infer<typeof CreateEntry>) {
    return this.db.diaryEntry.create({ data: { ...dto, day: dto.day ?? localDay() } });
  }

  @Put(":id")
  async update(@Param("id", ParseIntPipe) id: number, @Body(new ZodPipe(UpdateEntry)) dto: z.infer<typeof UpdateEntry>) {
    await this.db.diaryEntry.update({ where: { id }, data: dto });
    return this.db.diaryEntry.findUniqueOrThrow({ where: { id } });
  }

  @Delete(":id")
  async remove(@Param("id", ParseIntPipe) id: number) {
    await this.db.diaryEntry.delete({ where: { id } });
    return { ok: true };
  }
}

function nextMonth(month: string): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const d = new Date(y, m, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}
