import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { App } from "antd";
import { LeftOutlined, RightOutlined } from "@ant-design/icons";
import { api } from "../lib/api";
import type { WeeklyReport } from "../lib/types";
import { Button, Chip, EmptyState, Fields, Field, Kpi, Loading, Panel, Row } from "../components/ui";
import { useStagger } from "../components/motion/Reveal";
import { PageHead } from "../components/layout/PageHead";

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
  const alerts = useStagger<HTMLDivElement>();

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
      <PageHead
        eyebrow="REVIEW"
        title="周报月报"
        desc="机器把事实摆出来，判断由你写"
        actions={
          <>
            <div className="seg-ctl" style={{ alignItems: "center" }}>
              <button type="button" onClick={() => r && setPeriod(shiftPeriod(kind, r.periodKey, -1))} aria-label="上一周期">
                <LeftOutlined style={{ fontSize: 11 }} />
              </button>
              <span className="mono" style={{ padding: "6px 10px", fontSize: "var(--fs-base)", color: "var(--text)" }}>
                {r?.periodKey ?? "—"}
              </span>
              <button
                type="button"
                onClick={() => r && setPeriod(shiftPeriod(kind, r.periodKey, 1))}
                disabled={isCurrent}
                aria-label="下一周期"
                style={{ opacity: isCurrent ? 0.4 : 1 }}
              >
                <RightOutlined style={{ fontSize: 11 }} />
              </button>
            </div>
            <div className="seg-ctl">
              <button
                type="button"
                className={kind === "weekly" ? "on" : undefined}
                onClick={() => {
                  setKind("weekly");
                  setPeriod(undefined);
                }}
              >
                周
              </button>
              <button
                type="button"
                className={kind === "monthly" ? "on" : undefined}
                onClick={() => {
                  setKind("monthly");
                  setPeriod(undefined);
                }}
              >
                月
              </button>
            </div>
          </>
        }
      />

      {report.isLoading || !r ? (
        <Loading label="LOADING REPORT" />
      ) : (
        <>
          <div className="mono" style={{ marginTop: 12, fontSize: "var(--fs-xs)", color: "var(--text-3)" }}>
            {r.bounds.start} — {r.bounds.end}
          </div>

          <section className="kpi-grid">
            <Kpi no="01" label="任务完成" value={r.tasks.done} delay={0} foot={<span>新建 {r.tasks.created} · 逾期 {r.tasks.overdue}</span>} />
            <Kpi
              no="02"
              label="习惯打卡"
              value={r.habits.checkCount}
              delay={55}
              foot={<span>{r.habits.items.length ? r.habits.items.map((h) => `${h.emoji}${h.weekCount}`).join(" · ") : "还没有习惯"}</span>}
            />
            <Kpi
              no="03"
              label={kind === "weekly" ? "本周支出" : "本月支出"}
              value={yuan(r.ledger.expenseYuan).replace("¥", "")}
              unit="元"
              delay={110}
              foot={<span>结余 {yuan(r.ledger.balanceYuan)}</span>}
            />
            <Kpi no="04" label="新增笔记" value={r.notes.created} delay={165} foot={<span>知识积累</span>} />
          </section>

          <div className="cols" style={{ gridTemplateColumns: "1fr 1fr" }}>
            <Panel no="05" title="健康" count={`记录 ${r.health.loggedDays} 天`}>
              {r.health.loggedDays === 0 ? (
                <EmptyState code="NO HEALTH LOG">本期还没有健康记录</EmptyState>
              ) : (
                <Fields>
                  <Field label="运动" value={`${r.health.exerciseMinutes}`} />
                  <Field label="平均睡眠" value={r.health.avgSleepMinutes != null ? `${(r.health.avgSleepMinutes / 60).toFixed(1)} h` : "—"} />
                  <Field
                    label="体重变化"
                    value={
                      r.health.weightStartKg != null && r.health.weightEndKg != null
                        ? `${r.health.weightEndKg - r.health.weightStartKg >= 0 ? "+" : ""}${(r.health.weightEndKg - r.health.weightStartKg).toFixed(1)}`
                        : "—"
                    }
                    tone={
                      r.health.weightStartKg != null && r.health.weightEndKg != null && r.health.weightEndKg < r.health.weightStartKg
                        ? "green"
                        : "default"
                    }
                  />
                </Fields>
              )}
            </Panel>

            <Panel no="06" title="监控 · 买入信号" count={`${r.monitors.buyAlerts.length} 条`}>
              {r.monitors.buyAlerts.length === 0 ? (
                <EmptyState code="NO SIGNAL">本期没有触发买入条件的监控项</EmptyState>
              ) : (
                <div ref={alerts.ref} className={alerts.className}>
                  {r.monitors.buyAlerts.map((a) => (
                    <Row
                      key={a.id}
                      title={a.name}
                      sub={a.reason}
                      right={
                        <span className="row-fields">
                          <span className="mono">
                            {a.value ?? "—"} {a.unit ?? ""}
                          </span>
                          <Chip tone="orange">买入</Chip>
                        </span>
                      }
                      tone="orange"
                    />
                  ))}
                </div>
              )}
            </Panel>
          </div>

          <div style={{ marginTop: 12 }}>
            <Panel no="07" title="我的复盘">
              <div className="panel-body-pad">
                <textarea
                  className="textarea"
                  placeholder="这个周期做得好的、卡住的、下个周期要改的一件事…"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  style={{ minHeight: 180 }}
                  maxLength={20000}
                />
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 10 }}>
                  <span className="mono" style={{ fontSize: "var(--fs-xs)", color: "var(--text-3)" }}>
                    {draft.length} / 20000
                  </span>
                  <Button variant="primary" disabled={!dirty || !draft.trim() || saveReflection.isPending} onClick={() => saveReflection.mutate()}>
                    保存
                  </Button>
                </div>
              </div>
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
