import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Button, Empty, Input, Segmented, Skeleton, Tag, Typography } from "antd";
import { HeartOutlined, LeftOutlined, RightOutlined, SaveOutlined, ShoppingOutlined } from "@ant-design/icons";
import { api } from "../lib/api";
import type { WeeklyReport } from "../lib/types";
import { PageHeader } from "../components/PageHeader";

function yuan(n: number): string {
  return `¥${n.toFixed(2)}`;
}

/** 周期键偏移：weekly "2026-W48" ±n 周；monthly "2026-11" ±n 月 */
function shiftPeriod(kind: "weekly" | "monthly", key: string, delta: number): string {
  if (kind === "monthly") {
    const [y, m] = key.split("-").map(Number) as [number, number];
    const d = new Date(y, m - 1 + delta, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  }
  const [yStr, wStr] = key.split("-W");
  const jan4 = new Date(`${yStr}-01-04T00:00:00`);
  const monday = new Date(jan4);
  monday.setDate(jan4.getDate() - ((jan4.getDay() + 6) % 7) + 3);
  monday.setDate(monday.getDate() + (Number(wStr) - 1 + delta) * 7 - 3);
  // 回到 ISO 周键
  const target = new Date(monday);
  const dayNr = (monday.getDay() + 6) % 7;
  target.setDate(monday.getDate() - dayNr + 3);
  const firstThursday = new Date(target.getFullYear(), 0, 4);
  const week = 1 + Math.round((target.valueOf() - firstThursday.valueOf()) / (7 * 86400_000));
  return `${target.getFullYear()}-W${String(week).padStart(2, "0")}`;
}

export function ReportsPage() {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [kind, setKind] = useState<"weekly" | "monthly">("weekly");
  const [period, setPeriod] = useState<string | undefined>();
  const [draft, setDraft] = useState("");

  const report = useQuery({
    queryKey: ["reports", kind, period],
    queryFn: () => api.get<WeeklyReport>(`/reports?kind=${kind}${period ? `&period=${period}` : ""}`),
  });

  useEffect(() => {
    setDraft(report.data?.reflection?.content ?? "");
  }, [report.data?.periodKey, report.data?.reflection?.content]);

  const saveReflection = useMutation({
    mutationFn: () =>
      api.post("/reports/reflection", {
        periodKey: report.data?.periodKey,
        kind,
        content: draft,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["reports"] });
      void message.success("复盘已保存");
    },
    onError: (e: Error) => void message.error(e.message),
  });

  const r = report.data;
  const dirty = r != null && draft !== (r.reflection?.content ?? "");
  const isCurrent = period == null || period === r?.periodKey;

  return (
    <div>
      <PageHeader
        title="周报月报"
        description="机器把事实摆出来，判断由你写"
        extra={
          <>
            <div className="card-modern flex items-center">
              <Button
                type="text"
                size="small"
                icon={<LeftOutlined />}
                onClick={() => r && setPeriod(shiftPeriod(kind, r.periodKey, -1))}
                aria-label="上一周期"
              />
              <Typography.Text strong className="px-2 text-[13px]">
                {r?.periodKey ?? "—"}
              </Typography.Text>
              <Button
                type="text"
                size="small"
                icon={<RightOutlined />}
                disabled={isCurrent}
                onClick={() => r && setPeriod(shiftPeriod(kind, r.periodKey, 1))}
                aria-label="下一周期"
              />
            </div>
            <Segmented
              value={kind}
              onChange={(v) => {
                setKind(v as "weekly" | "monthly");
                setPeriod(undefined);
              }}
              options={[
                { label: "周", value: "weekly" },
                { label: "月", value: "monthly" },
              ]}
            />
          </>
        }
      />

      {report.isLoading || !r ? (
        <div className="card-modern mt-4 p-6"><Skeleton active paragraph={{ rows: 8 }} /></div>
      ) : (
        <>
          <div className="mt-3 text-[13px] text-neutral-500">
            周期 <b className="text-neutral-800 dark:text-neutral-100">{r.periodKey}</b>
            <span className="ml-2">{r.bounds.start} – {r.bounds.end}</span>
          </div>

          {/* KPI 四联 */}
          <div className="mt-4 grid grid-cols-2 gap-4 xl:grid-cols-4">
            <Kpi
              label="任务完成"
              value={`${r.tasks.done}`}
              hint={`新建 ${r.tasks.created} · 逾期 ${r.tasks.overdue}`}
            />
            <Kpi
              label="习惯打卡"
              value={`${r.habits.checkCount}`}
              hint={r.habits.items.length ? r.habits.items.map((h) => `${h.emoji}${h.weekCount}`).join(" · ") : "还没有习惯"}
            />
            <Kpi
              label={kind === "weekly" ? "本周支出" : "本月支出"}
              value={yuan(r.ledger.expenseYuan)}
              hint={`收入 ${yuan(r.ledger.incomeYuan)} · 结余 ${yuan(r.ledger.balanceYuan)}`}
            />
            <Kpi label="新增笔记" value={`${r.notes.created}`} hint="知识积累" />
          </div>

          {/* 健康维度 */}
          <section className="card-modern mt-4 p-5">
            <div className="mb-3 flex items-center gap-2">
              <HeartOutlined className="text-rose-500" />
              <span className="text-[13px] font-semibold">健康</span>
              <Tag className="!m-0">记录 {r.health.loggedDays} 天</Tag>
            </div>
            {r.health.loggedDays === 0 ? (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="本期还没有健康记录" />
            ) : (
              <div className="grid grid-cols-3 gap-4 text-center">
                <div>
                  <div className="text-xs text-neutral-500">运动</div>
                  <div className="tabular-nums mt-1 text-[17px] font-semibold">
                    {r.health.exerciseMinutes} <span className="text-xs font-normal text-neutral-500">分钟</span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-neutral-400">{r.health.exerciseDays} 天有运动</div>
                </div>
                <div>
                  <div className="text-xs text-neutral-500">平均睡眠</div>
                  <div className="tabular-nums mt-1 text-[17px] font-semibold">
                    {r.health.avgSleepMinutes != null
                      ? `${(r.health.avgSleepMinutes / 60).toFixed(1)}`
                      : "—"}{" "}
                    <span className="text-xs font-normal text-neutral-500">小时</span>
                  </div>
                </div>
                <div>
                  <div className="text-xs text-neutral-500">体重变化</div>
                  <div className="tabular-nums mt-1 text-[17px] font-semibold">
                    {r.health.weightStartKg != null && r.health.weightEndKg != null
                      ? `${(r.health.weightEndKg - r.health.weightStartKg >= 0 ? "+" : "")}${(r.health.weightEndKg - r.health.weightStartKg).toFixed(1)}`
                      : "—"}{" "}
                    <span className="text-xs font-normal text-neutral-500">kg</span>
                  </div>
                  {r.health.weightStartKg != null && r.health.weightEndKg != null && (
                    <div className="mt-0.5 text-[11px] text-neutral-400">
                      {r.health.weightStartKg} → {r.health.weightEndKg}
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* 买入信号 */}
          <section className="card-modern mt-4 p-5">
            <div className="mb-3 flex items-center gap-2">
              <ShoppingOutlined className="text-emerald-600" />
              <span className="text-[13px] font-semibold">监控 · 买入信号</span>
              <Tag className="!m-0">{r.monitors.buyAlerts.length} 条</Tag>
            </div>
            {r.monitors.buyAlerts.length === 0 ? (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="本期没有触发买入条件的监控项" />
            ) : (
              <ul className="divide-y divide-black/5 dark:divide-white/5">
                {r.monitors.buyAlerts.map((a) => (
                  <li key={a.id} className="flex items-center gap-3 py-2.5 text-[13px]">
                    <span className="text-lg">{a.emoji}</span>
                    <span className="font-medium">{a.name}</span>
                    <span className="tabular-nums">
                      {a.value ?? "—"} {a.unit ?? ""}
                    </span>
                    {a.targetValue != null && (
                      <Typography.Text type="secondary" className="text-xs">
                        目标 {a.targetValue}
                      </Typography.Text>
                    )}
                    <span className="ml-auto text-xs text-neutral-500">{a.reason}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* 我的复盘 */}
          <section className="card-modern mt-4 p-5">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[13px] font-semibold">我的复盘</span>
              <Button
                type="primary"
                size="small"
                icon={<SaveOutlined />}
                disabled={!dirty || !draft.trim()}
                loading={saveReflection.isPending}
                onClick={() => saveReflection.mutate()}
              >
                保存
              </Button>
            </div>
            <Input.TextArea
              autoSize={{ minRows: 8, maxRows: 20 }}
              placeholder="这个周期做得好的、卡住的、下个周期要改的一件事…"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={20000}
            />
            <div className="mt-1 text-right text-[11px] text-neutral-400">{draft.length} / 20000</div>
          </section>
        </>
      )}
    </div>
  );
}

function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="card-modern p-4">
      <div className="text-xs text-neutral-500">{label}</div>
      <div className="mt-1 tabular-nums text-[24px] font-semibold leading-tight">{value}</div>
      {hint && <div className="mt-1 text-[11px] text-neutral-400">{hint}</div>}
    </div>
  );
}
