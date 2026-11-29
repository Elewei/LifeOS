import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Button, Empty, Input, Segmented, Skeleton, Tag, Typography } from "antd";
import { SaveOutlined, ShoppingOutlined } from "@ant-design/icons";
import { api } from "../lib/api";
import type { WeeklyReport } from "../lib/types";
import { PageHeader } from "../components/PageHeader";

function yuan(n: number): string {
  return `¥${n.toFixed(2)}`;
}

export function ReportsPage() {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [kind, setKind] = useState<"weekly" | "monthly">("weekly");
  const [draft, setDraft] = useState("");

  const report = useQuery({
    queryKey: ["reports", kind],
    queryFn: () => api.get<WeeklyReport>(`/reports?kind=${kind}`),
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

  return (
    <div>
      <PageHeader
        title="周报月报"
        description="机器把事实摆出来，判断由你写"
        extra={
          <Segmented
            value={kind}
            onChange={(v) => setKind(v as "weekly" | "monthly")}
            options={[
              { label: "本周", value: "weekly" },
              { label: "本月", value: "monthly" },
            ]}
          />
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
