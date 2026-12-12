import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { App } from "antd";
import { useNavigate } from "react-router-dom";
import { localDay } from "@lifeos/shared";
import { api } from "../lib/api";
import { money, yuan } from "../lib/format";
import type { Goal, OverviewToday } from "../lib/types";
import {
  Bar,
  Check,
  Chip,
  EmptyState,
  Fields,
  Field,
  Kpi,
  Notice,
  Panel,
  Priority,
  Row,
  SegBar,
  segFilled,
  Button,
  Sk,
  SkeletonPanel,
} from "../components/ui";
import { useStagger } from "../components/motion/Reveal";

/** 两个 YYYY-MM-DD 之间的天数差（to - from） */
function dayDiff(from: string, to: string): number {
  const a = new Date(`${from}T00:00:00`).getTime();
  const b = new Date(`${to}T00:00:00`).getTime();
  return Math.round((b - a) / 86400_000);
}

function greeting(): string {
  const h = new Date().getHours();
  if (h < 5) return "夜深了";
  if (h < 11) return "早上好";
  if (h < 14) return "中午好";
  if (h < 18) return "下午好";
  return "晚上好";
}

const WEEKDAYS = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

/** 首屏数据到达前的占位：与真实布局同构（页头 + 4 个指标 + 双栏面板），避免空白与跳动 */
function TodaySkeleton() {
  return (
    <div aria-hidden="true">
      <div className="sk-head">
        <Sk w={110} h={10} />
        <Sk w={320} h={30} />
      </div>
      <div className="kpi-grid">
        {Array.from({ length: 4 }, (_, i) => (
          <div className="kpi" key={i}>
            <Sk w={64} h={10} />
            <Sk w={`${34 + i * 5}%`} h={30} className="sk-kpi-num" />
            <Sk w={68} h={16} />
          </div>
        ))}
      </div>
      <div className="cols">
        <div className="col">
          <SkeletonPanel rows={1} />
          <SkeletonPanel rows={3} />
          <SkeletonPanel rows={2} />
        </div>
        <div className="col">
          <SkeletonPanel rows={1} />
          <SkeletonPanel rows={2} />
          <SkeletonPanel rows={3} />
        </div>
      </div>
    </div>
  );
}

export function TodayPage() {
  const { message } = App.useApp();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ["overview"],
    queryFn: () => api.get<OverviewToday>("/overview/today"),
  });

  const toggleTask = useMutation({
    mutationFn: (id: number) => api.post(`/tasks/${id}/toggle`),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["overview"] }),
  });
  const toggleHabit = useMutation({
    mutationFn: (id: number) => api.post(`/habits/${id}/checks`),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["overview"] }),
  });

  /** 目标行内 ±N 推进的草稿（按目标 id 存） */
  const [goalDelta, setGoalDelta] = useState<Record<number, string>>({});

  // 目标推进：乐观更新。接口 2ms 就回，但先改本地缓存可以让进度条当场动起来。
  const bumpGoal = useMutation({
    mutationFn: ({ id, delta }: { id: number; delta: number }) => api.post<Goal>(`/goals/${id}/bump`, { delta }),
    onMutate: async ({ id, delta }) => {
      await qc.cancelQueries({ queryKey: ["overview"] });
      const prev = qc.getQueryData<OverviewToday>(["overview"]);
      qc.setQueryData<OverviewToday>(["overview"], (old) => {
        if (!old) return old;
        return {
          ...old,
          goals: old.goals.map((g) => {
            if (g.id !== id) return g;
            const current = Math.max(0, Math.min(g.target, g.current + delta));
            return { ...g, current, percent: Math.min(100, Math.round((current / g.target) * 100)) };
          }),
        };
      });
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(["overview"], ctx.prev);
    },
    onSuccess: (g: Goal) => {
      if (g.stage === "done") void message.success(`目标达成：${g.title}`);
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ["overview"] });
      void qc.invalidateQueries({ queryKey: ["goals"] });
    },
  });

  const taskList = useStagger<HTMLDivElement>();
  const habitList = useStagger<HTMLDivElement>();

  if (isLoading || !data) return <TodaySkeleton />;

  const today = localDay();
  const now = new Date();
  const openCount = data.tasks.topOpen.length;
  const habitDone = data.habits.items.filter((h) => h.checkedToday).length;
  const exercisePct = data.health.weekExerciseGoal
    ? Math.min(100, Math.round((data.health.weekExerciseMinutes / data.health.weekExerciseGoal) * 100))
    : 0;

  // 需要你行动：生日 + 逾期联系 + 待沉淀笔记
  const actions: { id: string; title: string; sub: string; right: string; onClick: () => void }[] = [];
  for (const b of data.contacts.birthdays.slice(0, 3)) {
    actions.push({
      id: `b-${b.id}`,
      title: `${b.name} · 生日`,
      sub: "联系人",
      right: b.daysLeft === 0 ? "今天" : `T-${b.daysLeft}d`,
      onClick: () => navigate("/contacts"),
    });
  }
  for (const o of data.contacts.overdue.slice(0, 3)) {
    actions.push({
      id: `o-${o.id}`,
      title: `${o.name} · 该联系了`,
      sub: o.daysSinceContact == null ? "从未联系" : `${o.daysSinceContact} 天没联系`,
      right: "逾期",
      onClick: () => navigate("/contacts"),
    });
  }
  if (data.lifeos.inboxNotes > 0) {
    actions.push({
      id: "inbox",
      title: `${data.lifeos.inboxNotes} 篇笔记待沉淀`,
      sub: "知识库收件箱",
      right: "收件箱",
      onClick: () => navigate("/notes"),
    });
  }

  const doy = dayDiff(`${now.getFullYear()}-01-01`, today) + 1;
  // 最近一条到期提醒（通知菱形只给真正不可逆的事）
  const urgentRenewal = data.lifeos.renewalsExpiring[0];

  return (
    <div>
      <div className="page-head">
        <div className="ghost-num" style={{ right: 0, top: -18, fontSize: 150 }} aria-hidden="true">
          {String(doy).padStart(3, "0")}
        </div>
        <div>
          <div className="page-eyebrow">
            {WEEKDAYS[now.getDay()]} · {now.getHours() < 11 ? "上午" : now.getHours() < 18 ? "下午" : "晚间"}
          </div>
          <h1 className="page-title">
            {greeting()}，Elpcoin<em>{openCount > 0 ? `今天还剩 ${openCount} 件事` : "今天的事都做完了"}</em>
          </h1>
        </div>
        <div className="page-actions">
          <div className="fields" style={{ border: "1px solid var(--line-2)", background: "var(--surface)" }}>
            <div style={{ padding: "8px 15px" }}>
              <div className="field-k">OPEN</div>
              <div className="field-v" style={{ fontSize: 15, marginTop: 3 }}>
                {String(data.tasks.openCount).padStart(2, "0")}
              </div>
            </div>
            <div style={{ padding: "8px 15px" }}>
              <div className="field-k">DONE</div>
              <div className="field-v" style={{ fontSize: 15, marginTop: 3 }}>
                {String(data.tasks.doneToday).padStart(2, "0")}
              </div>
            </div>
            <div style={{ padding: "8px 15px" }}>
              <div className="field-k">OVERDUE</div>
              <div
                className="field-v"
                style={{ fontSize: 15, marginTop: 3, color: data.tasks.overdueCount ? "var(--orange)" : undefined }}
              >
                {String(data.tasks.overdueCount).padStart(2, "0")}
              </div>
            </div>
          </div>
        </div>
      </div>

      <section className="kpi-grid">
        <Kpi
          no="01"
          label="待办"
          value={data.tasks.openCount}
          unit="项"
          delay={0}
          foot={data.tasks.overdueCount > 0 ? <Chip tone="orange">逾期 {data.tasks.overdueCount}</Chip> : <Chip tone="green">ON TRACK</Chip>}
        />
        <Kpi
          no="02"
          label="今日习惯"
          value={habitDone}
          unit={`/ ${data.habits.total}`}
          delay={55}
          foot={<Chip tone="lime">{data.habits.total ? `${Math.round((habitDone / data.habits.total) * 100)}%` : "—"}</Chip>}
        />
        <Kpi
          no="03"
          label="本月支出"
          value={money(Math.round(data.ledger.monthExpenseYuan * 100), { compact: true }).replace("¥", "")}
          unit="元"
          delay={110}
          foot={<Chip tone="lime">结余 {yuan(data.ledger.monthIncomeYuan - data.ledger.monthExpenseYuan)}</Chip>}
        />
        <Kpi
          no="04"
          label="本周运动"
          value={data.health.weekExerciseMinutes}
          unit={`/ ${data.health.weekExerciseGoal} 分`}
          delay={165}
          foot={<Chip tone={exercisePct >= 100 ? "green" : "yellow"}>{exercisePct}%</Chip>}
        />
      </section>

      <div className="cols">
        <div className="col">
          <Panel
            no="01"
            title="今日待办"
            count={`${openCount} 项未完成`}
            more="全部"
            onMore={() => navigate("/tasks")}
          >
            {data.tasks.topOpen.length === 0 ? (
              <EmptyState code="INBOX ZERO">收集箱空了，去添加一个吧</EmptyState>
            ) : (
              <div ref={taskList.ref} className={taskList.className}>
                {data.tasks.topOpen.map((t) => (
                  <Row
                    key={t.id}
                    done={Boolean(t.doneAt)}
                    title={t.title}
                    right={
                      <span className="row-fields">
                        <Priority level={t.priority} />
                        {t.tag && <Chip>{t.tag}</Chip>}
                        {t.dueDay && (
                          <span style={{ color: t.dueDay < today ? "var(--orange)" : "var(--text-3)" }}>
                            {t.dueDay < today ? "逾期 " : ""}
                            {t.dueDay.slice(5)}
                          </span>
                        )}
                      </span>
                    }
                  >
                    <Check checked={Boolean(t.doneAt)} onChange={() => toggleTask.mutate(t.id)} label={t.title} />
                  </Row>
                ))}
              </div>
            )}
          </Panel>

          <Panel
            no="02"
            title="习惯打卡"
            count={`${habitDone} / ${data.habits.total}`}
            more="管理"
            onMore={() => navigate("/habits")}
          >
            {data.habits.items.length === 0 ? (
              <EmptyState code="NO HABITS">还没有习惯，去建立第一个吧</EmptyState>
            ) : (
              // 容器封顶两行再多露一截：习惯再多也只在内部滚动，不把整页越撑越长
              <div className="tile-scroll">
                <div ref={habitList.ref} className={`card-grid-3 ${habitList.className}`}>
                  {data.habits.items.map((h) => (
                    <div
                      key={h.id}
                      className={`tile ${h.checkedToday ? "is-ok" : ""}`}
                      onClick={() => toggleHabit.mutate(h.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => e.key === "Enter" && toggleHabit.mutate(h.id)}
                    >
                      <div className="tile-top">
                        <span className="tile-emoji">{h.emoji}</span>
                        <span className="tile-name">{h.name}</span>
                      </div>
                      <div className="tile-stat">
                        <b>{h.checkedToday ? "✓" : "—"}</b>
                        <span>{h.checkedToday ? "已完成" : "今日待打卡"}</span>
                      </div>
                      <div style={{ marginTop: 8 }}>
                        <Bar value={h.checkedToday ? 1 : 0} />
                      </div>
                      {h.checkedToday && <span className="tile-flag">DONE</span>}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Panel>

          <Panel
            no="03"
            title="目标进度"
            count={data.goals.length > 4 ? `显示 4 / ${data.goals.length}` : `${data.goals.length} ACTIVE`}
            more="全部"
            onMore={() => navigate("/goals")}
          >
            {data.goals.length === 0 ? (
              <EmptyState code="NO GOALS">还没有进行中的目标</EmptyState>
            ) : (
              <div>
                {data.goals.slice(0, 4).map((g) => {
                  const draft = goalDelta[g.id];
                  const delta = Number(draft);
                  return (
                    <div key={g.id} style={{ padding: "10px 14px", borderBottom: "1px solid var(--line)" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }}>
                        <span className="row-title" style={{ flex: 1, minWidth: 0 }}>
                          {g.title}
                          <em
                            className="mono"
                            style={{ fontStyle: "normal", fontSize: "var(--fs-xs)", color: "var(--text-3)", marginLeft: 7 }}
                          >
                            {g.current}/{g.target}
                            {g.unit ?? ""}
                          </em>
                        </span>
                        {/* 行内推进：+1 一步，±N 自定义增量 */}
                        <span
                          className="row-actions"
                          style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Button
                            size="sm"
                            ariaLabel={`${g.title} +1`}
                            disabled={g.percent >= 100}
                            onClick={() => bumpGoal.mutate({ id: g.id, delta: 1 })}
                          >
                            +1
                          </Button>
                          <input
                            className="input input--num"
                            type="number"
                            placeholder="±N"
                            aria-label={`${g.title} 自定义增量`}
                            value={draft ?? ""}
                            onChange={(e) => setGoalDelta((d) => ({ ...d, [g.id]: e.target.value }))}
                            onKeyDown={(e) => {
                              if (e.key !== "Enter" || !Number.isFinite(delta) || delta === 0) return;
                              bumpGoal.mutate({ id: g.id, delta });
                              setGoalDelta((d) => ({ ...d, [g.id]: "" }));
                            }}
                          />
                          <Button
                            size="sm"
                            disabled={!Number.isFinite(delta) || delta === 0}
                            onClick={() => {
                              bumpGoal.mutate({ id: g.id, delta });
                              setGoalDelta((d) => ({ ...d, [g.id]: "" }));
                            }}
                          >
                            推进
                          </Button>
                        </span>
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 7 }}>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <SegBar filled={segFilled(g.percent)} />
                        </div>
                        <span className="mono" style={{ color: "var(--yellow-ink)", width: 38, textAlign: "right", flexShrink: 0 }}>
                          {g.percent}%
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Panel>
        </div>

        <div className="col">
          {/* 通知菱形：只用于真正不可逆的事 */}
          {urgentRenewal && (
            <Notice
              title={`${urgentRenewal.name} ${dayDiff(today, urgentRenewal.dueDay)} 天后到期`}
              sub="逾期将导致解析中断与域名被释放"
              right={`T-${dayDiff(today, urgentRenewal.dueDay)}d`}
            />
          )}

          <Panel no="04" title="本月收支" count={today.slice(0, 7)} more="明细" onMore={() => navigate("/ledger")}>
            <Fields>
              <Field label="收入" value={`¥${yuan(data.ledger.monthIncomeYuan)}`} />
              <Field label="支出" value={`¥${yuan(data.ledger.monthExpenseYuan)}`} />
              <Field
                label="结余"
                value={`¥${yuan(data.ledger.monthIncomeYuan - data.ledger.monthExpenseYuan)}`}
                tone={data.ledger.monthIncomeYuan >= data.ledger.monthExpenseYuan ? "green" : "orange"}
              />
            </Fields>
            <div style={{ padding: "13px 14px", fontSize: "var(--fs-xs)", color: "var(--text-3)" }}>
              今日支出 ¥{yuan(data.ledger.todayExpenseYuan)}
            </div>
          </Panel>

          {actions.length > 0 && (
            <Panel no="05" title="需要你行动" count={actions.length}>
              <div>
                {actions.map((a, i) => (
                  <Row
                    key={a.id}
                    idx={String(i + 1).padStart(2, "0")}
                    title={a.title}
                    sub={a.sub}
                    right={<span style={{ color: "var(--orange)" }}>{a.right}</span>}
                    tone="orange"
                    onClick={a.onClick}
                  />
                ))}
              </div>
            </Panel>
          )}

          <Panel
            no="06"
            title="监控信号"
            count={`${data.monitors.activeCount} ACTIVE`}
            more="监控"
            onMore={() => navigate("/monitors")}
          >
            {data.monitors.alerts.length === 0 ? (
              <EmptyState code="NO SIGNAL">
                {data.monitors.activeCount > 0
                  ? `${data.monitors.activeCount} 个监控在盯，暂时不需要出手`
                  : "还没有监控项，比如盯一下硬盘价格"}
              </EmptyState>
            ) : (
              <div>
                {data.monitors.alerts.slice(0, 3).map((a) => (
                  <Row
                    key={a.id}
                    title={a.name}
                    sub={`${a.value} / 目标 ${a.targetValue} ${a.unit ?? ""}`}
                    right={<Chip tone="orange">买入</Chip>}
                    tone="orange"
                  />
                ))}
              </div>
            )}
          </Panel>

          <Panel
            no="07"
            title="项目下一步"
            count={`${data.lifeos.projects.length} ACTIVE`}
            more="项目"
            onMore={() => navigate("/projects")}
          >
            {data.lifeos.projects.length === 0 ? (
              <EmptyState code="NO PROJECTS">还没有进行中的项目</EmptyState>
            ) : (
              <div>
                {data.lifeos.projects.slice(0, 4).map((p) => (
                  <Row
                    key={p.id}
                    title={p.name}
                    sub={p.nextAction ?? "还没写下下一步"}
                    onClick={() => navigate(`/projects/${p.id}`)}
                  />
                ))}
              </div>
            )}
          </Panel>

          <Panel no="08" title="今日健康" more="健康" onMore={() => navigate("/health")}>
            <Fields>
              <Field label="体重" value={data.health.today?.weightKg != null ? `${data.health.today.weightKg}` : "—"} />
              <Field
                label="运动"
                value={data.health.today?.exerciseMinutes != null ? `${data.health.today.exerciseMinutes} 分` : "—"}
              />
              <Field
                label="睡眠"
                value={data.health.today?.sleepMinutes != null ? `${(data.health.today.sleepMinutes / 60).toFixed(1)} h` : "—"}
              />
            </Fields>
            <div style={{ padding: "12px 14px" }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  fontSize: "var(--fs-xs)",
                  color: "var(--text-3)",
                  marginBottom: 6,
                }}
              >
                <span>本周运动</span>
                <span className="mono">
                  {data.health.weekExerciseMinutes} / {data.health.weekExerciseGoal} 分钟
                </span>
              </div>
              <Bar value={exercisePct / 100} thick />
              {data.health.loggedDays === 0 && (
                <div style={{ marginTop: 8, fontSize: "var(--fs-xs)", color: "var(--text-4)" }}>这周还没记录，去记一条吧</div>
              )}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
