import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Query } from "@nestjs/common";
import { z } from "zod";
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, centsToYuan, firstDayOfMonth, localDay, localMonth, shiftMonth, yuanToCents } from "@lifeos/shared";
import { PrismaService } from "../../prisma/prisma.service";
import { ZodPipe } from "../../common/zod.pipe";

const MONTH_RE = /^\d{4}-\d{2}$/;

const CreateEntry = z.object({
  kind: z.enum(["expense", "income"]).default("expense"),
  amount: z.number().positive().max(10_000_000, "金额过大"), // 元
  category: z.string().trim().min(1).max(20),
  memo: z.string().trim().max(200).optional(),
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

@Controller("ledger")
export class LedgerController {
  constructor(private readonly db: PrismaService) {}

  /** 某月流水（默认当月），按日期倒序 */
  @Get()
  list(@Query("month") month?: string) {
    const [gte, lt] = monthBounds(month);
    return this.db.ledgerEntry.findMany({
      where: { spentOn: { gte, lt } },
      orderBy: [{ spentOn: "desc" }, { id: "desc" }],
      take: 400,
    });
  }

  @Post()
  create(@Body(new ZodPipe(CreateEntry)) dto: z.infer<typeof CreateEntry>) {
    const { amount, day, ...rest } = dto;
    return this.db.ledgerEntry.create({
      data: { ...rest, cents: yuanToCents(amount), spentOn: day ?? localDay() },
    });
  }

  @Delete(":id")
  async remove(@Param("id", ParseIntPipe) id: number) {
    await this.db.ledgerEntry.delete({ where: { id } });
    return { ok: true };
  }

  /** 月度汇总 + 分类占比 + 近 6 个月趋势 */
  @Get("summary")
  async summary(@Query("month") month?: string) {
    const current = monthOf(month);
    const [gte, lt] = monthBounds(current);
    const rows = await this.db.ledgerEntry.findMany({ where: { spentOn: { gte, lt } } });

    const incomeCents = sum(rows.filter((r) => r.kind === "income").map((r) => r.cents));
    const expenseCents = sum(rows.filter((r) => r.kind === "expense").map((r) => r.cents));

    // 支出分类占比，降序
    const catCents = new Map<string, number>();
    for (const r of rows.filter((r) => r.kind === "expense")) {
      catCents.set(r.category, (catCents.get(r.category) ?? 0) + r.cents);
    }
    const byCategory = [...catCents.entries()]
      .map(([category, cents]) => ({ category, cents, yuan: centsToYuan(cents), share: expenseCents ? cents / expenseCents : 0 }))
      .sort((a, b) => b.cents - a.cents);

    // 近 6 个月收支趋势（含当月）
    const trend = [];
    for (let i = 5; i >= 0; i--) {
      const m = shiftMonth(current, -i);
      const [mg, ml] = monthBounds(m);
      const mRows = await this.db.ledgerEntry.findMany({ where: { spentOn: { gte: mg, lt: ml } } });
      trend.push({
        month: m,
        incomeYuan: centsToYuan(sum(mRows.filter((r) => r.kind === "income").map((r) => r.cents))),
        expenseYuan: centsToYuan(sum(mRows.filter((r) => r.kind === "expense").map((r) => r.cents))),
      });
    }

    return {
      month: current,
      incomeYuan: centsToYuan(incomeCents),
      expenseYuan: centsToYuan(expenseCents),
      balanceYuan: centsToYuan(incomeCents - expenseCents),
      byCategory,
      trend,
      categories: { expense: EXPENSE_CATEGORIES, income: INCOME_CATEGORIES },
    };
  }
}

function monthOf(month?: string): string {
  return month && MONTH_RE.test(month) ? month : localMonth();
}

/** 某月的 [起始日, 次月起始日) —— 字符串日期可直接做字典序比较 */
function monthBounds(month?: string): [string, string] {
  const m = monthOf(month);
  return [firstDayOfMonth(m), firstDayOfMonth(shiftMonth(m, 1))];
}

function sum(values: number[]): number {
  return values.reduce((acc, v) => acc + v, 0);
}
