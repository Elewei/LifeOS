import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Checkbox, Empty, Progress, Spin, Tag, Typography } from "antd";
import {
  ArrowRightOutlined,
  BellOutlined,
  BookOutlined,
  CheckSquareOutlined,
  FileTextOutlined,
  FireOutlined,
  FolderOutlined,
  HeartOutlined,
  TeamOutlined,
  WalletOutlined,
} from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import { MOOD_EMOJI, type Mood } from "@lifeos/shared";
import { api } from "../lib/api";
import { money, prettyDay, todayStr, yuan } from "../lib/format";
import type { OverviewToday } from "../lib/types";
import { StatCard } from "../components/StatCard";

function greeting(): string {
  const h = new Date().getHours();
  if (h < 5) return "夜深了";
  if (h < 11) return "早上好";
  if (h < 14) return "中午好";
  if (h < 18) return "下午好";
  return "晚上好";
}

export function TodayPage() {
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

  if (isLoading || !data) {
    return (
      <div className="flex h-full items-center justify-center">
        <Spin size="large" />
      </div>
    );
  }

  const today = todayStr();
  const habitAccent = "#10b981";
  const ledgerAccent = "#f59e0b";

  return (
    <div className="pb-2">
      {/* 问候区 */}
      <div className="page-header">
        <div>
          <Typography.Title level={3} style={{ marginBottom: 2 }}>
            {greeting()}
          </Typography.Title>
          <Typography.Text type="secondary">今天是 {prettyDay(today)}，把日子过成喜欢的样子。</Typography.Text>
        </div>
        <Typography.Text type="secondary" className="text-xs">
          LifeOS · 单用户本地工作台
        </Typography.Text>
      </div>

      {/* 概览数字 */}
      <div className="mt-4 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard
          icon={<CheckSquareOutlined />}
          label={`待办${data.tasks.overdueCount ? ` · 逾期 ${data.tasks.overdueCount}` : ""}`}
          value={data.tasks.openCount}
          suffix="项"
          accent="#10b981"
          onClick={() => navigate("/tasks")}
        />
        <StatCard
          icon={<FireOutlined />}
          label="今日已完成任务"
          value={data.tasks.doneToday}
          suffix="件"
          accent="#6366f1"
        />
        <StatCard
          icon={<WalletOutlined />}
          label="本月支出"
          value={money(Math.round(data.ledger.monthExpenseYuan * 100), { compact: true })}
          accent="#f59e0b"
          onClick={() => navigate("/ledger")}
        />
        <StatCard
          icon={<BookOutlined />}
          label="今日习惯"
          value={`${data.habits.doneToday}/${data.habits.total}`}
          accent="#ec4899"
          onClick={() => navigate("/habits")}
        />
      </div>

      {/* 双栏内容 */}
      <div className="mt-4 grid grid-cols-1 items-start gap-4 xl:grid-cols-5">
        {/* 左栏：今日待办 + 习惯 */}
        <div className="flex flex-col gap-4 xl:col-span-3">
          <section className="card-modern p-5">
            <header className="mb-3 flex items-center justify-between">
              <Typography.Text strong className="text-[15px]">
                今日待办
              </Typography.Text>
              <Button type="link" size="small" onClick={() => navigate("/tasks")}>
                全部任务 <ArrowRightOutlined />
              </Button>
            </header>
            {data.tasks.topOpen.length === 0 ? (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="收集箱空空如也，去添加一个吧" />
            ) : (
              <ul className="flex flex-col divide-y divide-black/5 dark:divide-white/5">
                {data.tasks.topOpen.map((t) => (
                  <li key={t.id} className="flex items-center gap-3 py-2.5">
                    <Checkbox onChange={() => toggleTask.mutate(t.id)} />
                    <span className="flex-1 truncate">{t.title}</span>
                    {t.priority === "high" && <Tag color="volcano">高</Tag>}
                    {t.dueDay && (
                      <Typography.Text type={t.dueDay < today ? "danger" : "secondary"} className="text-xs">
                        {t.dueDay < today ? "逾期 " : ""}
                        {t.dueDay.slice(5)}
                      </Typography.Text>
                    )}
                    {t.tag && <Tag>{t.tag}</Tag>}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card-modern p-5">
            <header className="mb-3 flex items-center justify-between">
              <Typography.Text strong className="text-[15px]">
                习惯打卡
              </Typography.Text>
              <Button type="link" size="small" onClick={() => navigate("/habits")}>
                管理习惯 <ArrowRightOutlined />
              </Button>
            </header>
            {data.habits.items.length === 0 ? (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="还没有习惯，去建立第一个吧" />
            ) : (
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                {data.habits.items.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => toggleHabit.mutate(h.id)}
                    className="flex items-center gap-2.5 rounded-xl border px-3 py-3 text-left transition"
                    style={{
                      borderColor: h.checkedToday ? `${h.accent}66` : "rgba(16,24,40,0.08)",
                      background: h.checkedToday ? `${h.accent}14` : "transparent",
                    }}
                  >
                    <span className="text-xl">{h.emoji}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-medium">{h.name}</span>
                      <span className="block text-xs" style={{ color: h.checkedToday ? h.accent : undefined }}>
                        {h.checkedToday ? "已完成 ✓" : "今日待打卡"}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* 健康：今日记录 + 本周运动达成 */}
          <section
            className="card-modern cursor-pointer p-5 card-hover"
            onClick={() => navigate("/health")}
          >
            <header className="mb-3 flex items-center justify-between">
              <Typography.Text strong className="text-[15px]">
                <HeartOutlined className="mr-1.5 text-rose-500" />
                今日健康
              </Typography.Text>
              <ArrowRightOutlined style={{ color: "rgba(16,24,40,0.35)" }} />
            </header>

            <div className="grid grid-cols-3 gap-3 text-center">
              <div>
                <div className="text-xs text-neutral-500">体重</div>
                <div className="tabular-nums mt-1 text-[15px] font-medium">
                  {data.health.today?.weightKg != null ? `${data.health.today.weightKg} kg` : "—"}
                </div>
              </div>
              <div>
                <div className="text-xs text-neutral-500">运动</div>
                <div className="tabular-nums mt-1 text-[15px] font-medium">
                  {data.health.today?.exerciseMinutes != null ? `${data.health.today.exerciseMinutes} 分钟` : "—"}
                </div>
              </div>
              <div>
                <div className="text-xs text-neutral-500">睡眠</div>
                <div className="tabular-nums mt-1 text-[15px] font-medium">
                  {data.health.today?.sleepMinutes != null
                    ? `${(data.health.today.sleepMinutes / 60).toFixed(1)} h`
                    : "—"}
                </div>
              </div>
            </div>

            <div className="mt-4">
              <div className="mb-1.5 flex items-center justify-between text-[13px]">
                <span className="text-neutral-500">本周运动</span>
                <span className="tabular-nums text-neutral-500">
                  {data.health.weekExerciseMinutes} / {data.health.weekExerciseGoal} 分钟
                </span>
              </div>
              <Progress
                percent={Math.min(100, Math.round((data.health.weekExerciseMinutes / data.health.weekExerciseGoal) * 100))}
                showInfo={false}
                size={["100%", 6]}
                strokeColor={{ from: "#fb7185", to: "#e11d48" }}
              />
              {data.health.loggedDays === 0 && (
                <div className="mt-2 text-xs text-neutral-400">这周还没记录，去记一条吧</div>
              )}
            </div>
          </section>
        </div>

        {/* 右栏：收支 + 目标 + 日记 */}
        <div className="flex flex-col gap-4 xl:col-span-2">
          <section className="card-modern cursor-pointer p-5 card-hover" onClick={() => navigate("/ledger")}>
            <header className="mb-3 flex items-center justify-between">
              <Typography.Text strong className="text-[15px]">
                本月收支
              </Typography.Text>
              <ArrowRightOutlined style={{ color: "rgba(16,24,40,0.35)" }} />
            </header>
            <div className="grid grid-cols-3 text-center">
              <div>
                <div className="text-xs text-neutral-500">收入</div>
                <div className="tabular-nums mt-1 text-[17px] font-semibold" style={{ color: habitAccent }}>
                  {yuan(data.ledger.monthIncomeYuan)}
                </div>
              </div>
              <div>
                <div className="text-xs text-neutral-500">支出</div>
                <div className="tabular-nums mt-1 text-[17px] font-semibold" style={{ color: ledgerAccent }}>
                  {yuan(data.ledger.monthExpenseYuan)}
                </div>
              </div>
              <div>
                <div className="text-xs text-neutral-500">结余</div>
                <div className="tabular-nums mt-1 text-[17px] font-semibold">
                  {yuan(data.ledger.monthIncomeYuan - data.ledger.monthExpenseYuan)}
                </div>
              </div>
            </div>
          </section>

          <section className="card-modern p-5">
            <header className="mb-3 flex items-center justify-between">
              <Typography.Text strong className="text-[15px]">
                目标进度
              </Typography.Text>
              <Button type="link" size="small" onClick={() => navigate("/goals")}>
                <ArrowRightOutlined />
              </Button>
            </header>
            {data.goals.length === 0 ? (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="还没有进行中的目标" />
            ) : (
              <ul className="flex flex-col gap-3.5">
                {data.goals.slice(0, 4).map((g) => (
                  <li key={g.id}>
                    <div className="mb-1.5 flex items-center justify-between text-[13px]">
                      <span className="truncate font-medium">{g.title}</span>
                      <span className="tabular-nums shrink-0 text-neutral-500">
                        {g.current}/{g.target} {g.unit ?? ""}
                      </span>
                    </div>
                    <Progress
                      percent={g.percent}
                      showInfo={false}
                      size={["100%", 6]}
                      strokeColor={{ from: "#34d399", to: "#059669" }}
                    />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section
            className="card-modern cursor-pointer p-5 card-hover"
            onClick={() => navigate("/diary")}
          >
            <header className="mb-3 flex items-center justify-between">
              <Typography.Text strong className="text-[15px]">
                最近日记
              </Typography.Text>
              <ArrowRightOutlined style={{ color: "rgba(16,24,40,0.35)" }} />
            </header>
            {data.diary ? (
              <div>
                <div className="mb-1 flex items-center gap-2 text-[13px]">
                  <span className="text-base">{data.diary.mood ? MOOD_EMOJI[data.diary.mood as Mood] : "📝"}</span>
                  <Typography.Text strong>{data.diary.heading ?? "无题"}</Typography.Text>
                  <Typography.Text type="secondary" className="text-xs">
                    {data.diary.day.slice(5)}
                  </Typography.Text>
                </div>
                <Typography.Paragraph type="secondary" className="!mb-0 text-[13px]" ellipsis={{ rows: 3 }}>
                  {data.diary.body}
                </Typography.Paragraph>
              </div>
            ) : (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="还没写过日记" />
            )}
          </section>

          {/* 监控提醒：有买入信号时置顶展示 */}
          <section
            className="card-modern cursor-pointer p-5 card-hover"
            onClick={() => navigate("/monitors")}
          >
            <header className="mb-3 flex items-center justify-between">
              <Typography.Text strong className="text-[15px]">
                监控提醒
              </Typography.Text>
              <ArrowRightOutlined style={{ color: "rgba(16,24,40,0.35)" }} />
            </header>
            {data.monitors.alerts.length === 0 ? (
              <Typography.Text type="secondary" className="text-[13px]">
                {data.monitors.activeCount > 0
                  ? `${data.monitors.activeCount} 个监控在盯，暂时不需要出手`
                  : "还没有监控项，比如盯一下硬盘价格"}
              </Typography.Text>
            ) : (
              <ul className="flex flex-col gap-2.5">
                {data.monitors.alerts.slice(0, 3).map((a) => (
                  <li key={a.id} className="flex items-center gap-2.5 rounded-xl px-3 py-2.5" style={{ background: "rgba(16,185,129,0.1)" }}>
                    <span className="text-lg">{a.emoji}</span>
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-medium">
                        {a.name}
                        <span className="tabular-nums ml-2" style={{ color: "#059669" }}>
                          {a.value} / 目标 {a.targetValue} {a.unit ?? ""}
                        </span>
                      </div>
                      <div className="text-xs text-neutral-500">建议买入 · {a.reason}</div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* 到期提醒：30 天窗口内 */}
          <section
            className="card-modern cursor-pointer p-5 card-hover"
            onClick={() => navigate("/renewals")}
          >
            <header className="mb-3 flex items-center justify-between">
              <Typography.Text strong className="text-[15px]">
                <BellOutlined className="mr-1.5 text-amber-500" />
                到期提醒
              </Typography.Text>
              <ArrowRightOutlined style={{ color: "rgba(16,24,40,0.35)" }} />
            </header>
            {data.lifeos.renewalsExpiring.length === 0 ? (
              <Typography.Text type="secondary" className="text-[13px]">
                未来 30 天没有要到期的域名、证书或订阅
              </Typography.Text>
            ) : (
              <ul className="flex flex-col gap-2">
                {data.lifeos.renewalsExpiring.slice(0, 4).map((r) => {
                  const left = dayDiff(today, r.dueDay);
                  return (
                    <li key={r.id} className="flex items-center gap-2.5 text-[13px]">
                      <span className="min-w-0 flex-1 truncate">{r.name}</span>
                      <Tag className="!m-0" color={left <= 7 ? "red" : "orange"}>
                        {left <= 0 ? "今天到期" : `${left} 天后`}
                      </Tag>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* 项目下一步 */}
          <section
            className="card-modern cursor-pointer p-5 card-hover"
            onClick={() => navigate("/projects")}
          >
            <header className="mb-3 flex items-center justify-between">
              <Typography.Text strong className="text-[15px]">
                <FolderOutlined className="mr-1.5 text-indigo-500" />
                项目下一步
              </Typography.Text>
              <ArrowRightOutlined style={{ color: "rgba(16,24,40,0.35)" }} />
            </header>
            {data.lifeos.projects.length === 0 ? (
              <Typography.Text type="secondary" className="text-[13px]">
                还没有进行中的项目
              </Typography.Text>
            ) : (
              <ul className="flex flex-col gap-2.5">
                {data.lifeos.projects.slice(0, 4).map((p) => (
                  <li key={p.id} className="text-[13px]">
                    <div className="font-medium">{p.name}</div>
                    <div className="truncate text-xs text-neutral-500">
                      {p.nextAction ?? "还没写下下一步"}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* 联系人：生日与该联系的人 */}
          {(data.contacts.birthdays.length > 0 || data.contacts.overdue.length > 0) && (
            <section
              className="card-modern cursor-pointer p-5 card-hover"
              onClick={() => navigate("/contacts")}
            >
              <header className="mb-3 flex items-center justify-between">
                <Typography.Text strong className="text-[15px]">
                  <TeamOutlined className="mr-1.5 text-pink-500" />
                  该联系的人
                </Typography.Text>
                <ArrowRightOutlined style={{ color: "rgba(16,24,40,0.35)" }} />
              </header>
              <ul className="flex flex-col gap-2">
                {data.contacts.birthdays.slice(0, 3).map((b) => (
                  <li key={`b-${b.id}`} className="flex items-center gap-2.5 text-[13px]">
                    <span className="min-w-0 flex-1 truncate">{b.name}</span>
                    <Tag className="!m-0" color={b.daysLeft <= 3 ? "red" : "rose"}>
                      {b.daysLeft === 0 ? "今天生日" : `${b.daysLeft} 天后生日`}
                    </Tag>
                  </li>
                ))}
                {data.contacts.overdue.slice(0, 3).map((o) => (
                  <li key={`o-${o.id}`} className="flex items-center gap-2.5 text-[13px]">
                    <span className="min-w-0 flex-1 truncate">{o.name}</span>
                    <Tag className="!m-0" color="orange">
                      {o.daysSinceContact == null ? "从未联系" : `${o.daysSinceContact} 天没联系`}
                    </Tag>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* 收件箱待沉淀 */}
          <section
            className="card-modern cursor-pointer p-5 card-hover"
            onClick={() => navigate("/notes")}
          >
            <header className="mb-2 flex items-center justify-between">
              <Typography.Text strong className="text-[15px]">
                <FileTextOutlined className="mr-1.5 text-emerald-600" />
                知识库收件箱
              </Typography.Text>
              <ArrowRightOutlined style={{ color: "rgba(16,24,40,0.35)" }} />
            </header>
            <Typography.Text type="secondary" className="text-[13px]">
              {data.lifeos.inboxNotes > 0
                ? `${data.lifeos.inboxNotes} 篇笔记还没沉淀归档`
                : "收件箱是空的，都沉淀好了"}
            </Typography.Text>
          </section>
        </div>
      </div>
    </div>
  );
}

/** 两个 YYYY-MM-DD 之间的天数差（due - today） */
function dayDiff(from: string, to: string): number {
  const a = new Date(`${from}T00:00:00`).getTime();
  const b = new Date(`${to}T00:00:00`).getTime();
  return Math.round((b - a) / 86400_000);
}
