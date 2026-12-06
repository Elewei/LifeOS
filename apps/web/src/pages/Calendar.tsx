import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { App, AutoComplete, DatePicker, Form, Input, Modal, Popconfirm, Segmented, Select } from "antd";
import { DeleteOutlined, LeftOutlined, PlusOutlined, RightOutlined } from "@ant-design/icons";
import { TASK_PRIORITIES, TASK_PRIORITY_LABEL } from "@lifeos/shared";
import dayjs from "dayjs";
import { api } from "../lib/api";
import { todayStr } from "../lib/format";
import type { Task, TaskCalendar } from "../lib/types";
import { Button, Check, Chip, Loading, Notice } from "../components/ui";
import { PageHead } from "../components/layout/PageHead";

interface TaskFormValues {
  title: string;
  notes?: string;
  priority: "low" | "normal" | "high";
  tag?: string;
  dueDay?: dayjs.Dayjs | null;
}

interface TaskDto {
  title: string;
  notes?: string;
  priority?: "low" | "normal" | "high";
  tag?: string;
  dueDay?: string | null;
}

const WEEKDAYS = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];

/** 优先级用几何而非颜色：三角大小 */
const PRI_SHAPE: Record<"low" | "normal" | "high", string> = {
  high: "var(--orange)",
  normal: "var(--text-3)",
  low: "var(--text-4)",
};

/** 月历网格：从周一开始的 6×7 = 42 格 */
function buildGrid(month: dayjs.Dayjs): dayjs.Dayjs[] {
  const first = month.startOf("month");
  const offset = (first.day() + 6) % 7;
  const start = first.subtract(offset, "day");
  return Array.from({ length: 42 }, (_, i) => start.add(i, "day"));
}

export function CalendarPage() {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [month, setMonth] = useState(() => dayjs().startOf("month"));
  const [dragTask, setDragTask] = useState<Task | null>(null);
  const [dropHint, setDropHint] = useState<string | null>(null);
  const [editing, setEditing] = useState<Task | null>(null);
  const [quickDay, setQuickDay] = useState<string | null>(null);
  const [form] = Form.useForm<TaskFormValues>();
  const today = todayStr();

  const monthKey = month.format("YYYY-MM");
  const calendar = useQuery({
    queryKey: ["tasks-calendar", monthKey],
    queryFn: () => api.get<TaskCalendar>(`/tasks/calendar?month=${monthKey}`),
  });
  const tags = useQuery({ queryKey: ["task-tags"], queryFn: () => api.get<string[]>("/tasks/tags") });
  const tagOptions = useMemo(() => (tags.data ?? []).map((t) => ({ value: t })), [tags.data]);

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ["tasks-calendar"] });
    void qc.invalidateQueries({ queryKey: ["tasks"] });
    void qc.invalidateQueries({ queryKey: ["overview"] });
  };

  const updateTask = useMutation({
    mutationFn: ({ id, body }: { id: number; body: TaskDto }) => api.patch<Task>(`/tasks/${id}`, body),
    onSuccess: invalidate,
    onError: (e: Error) => void message.error(e.message),
  });
  const createTask = useMutation({
    mutationFn: (body: TaskDto) => api.post<Task>("/tasks", body),
    onSuccess: () => {
      invalidate();
      setQuickDay(null);
      void message.success("已加到这一天");
    },
    onError: (e: Error) => void message.error(e.message),
  });
  const toggleTask = useMutation({
    mutationFn: (id: number) => api.post(`/tasks/${id}/toggle`),
    onSuccess: invalidate,
  });
  const removeTask = useMutation({
    mutationFn: (id: number) => api.del(`/tasks/${id}`),
    onSuccess: () => {
      invalidate();
      setEditing(null);
      void message.success("已删除");
    },
  });
  const postpone = useMutation({
    mutationFn: () => api.post<{ moved: number }>("/tasks/postpone-overdue", {}),
    onSuccess: (res) => {
      invalidate();
      void message.success(`已把 ${res.moved} 条逾期任务顺延到今天`);
    },
  });

  const byDay = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const t of calendar.data?.tasks ?? []) {
      if (!t.dueDay) continue;
      const list = map.get(t.dueDay) ?? [];
      list.push(t);
      map.set(t.dueDay, list);
    }
    return map;
  }, [calendar.data]);

  const grid = useMemo(() => buildGrid(month), [month]);

  const openQuickAdd = (day: string) => {
    setQuickDay(day);
    form.setFieldsValue({ title: "", priority: "normal", tag: undefined });
  };

  const submitQuickAdd = async () => {
    const values = await form.validateFields(["title", "priority", "tag"]);
    const title = values.title?.trim();
    if (!title || !quickDay) return;
    createTask.mutate({ title, priority: values.priority, tag: values.tag || undefined, dueDay: quickDay });
  };

  const openEditor = (task: Task) => {
    setEditing(task);
    form.setFieldsValue({
      title: task.title,
      notes: task.notes ?? undefined,
      priority: task.priority,
      tag: task.tag ?? undefined,
      dueDay: task.dueDay ? dayjs(task.dueDay) : null,
    });
  };

  const submitEdit = async () => {
    if (!editing) return;
    const values = await form.validateFields();
    updateTask.mutate({
      id: editing.id,
      body: {
        title: values.title,
        notes: values.notes || undefined,
        priority: values.priority,
        tag: values.tag || undefined,
        dueDay: values.dueDay ? (values.dueDay as dayjs.Dayjs).format("YYYY-MM-DD") : null,
      },
    });
  };

  const overdue = calendar.data?.overdueOpen ?? [];

  return (
    <div>
      <PageHead
        eyebrow="CALENDAR"
        title="任务日历"
        desc="任务按截止日铺在月历上，哪天堆多了一眼可见；拖到别的日期即改期"
        actions={<Button variant="ghost" onClick={() => setMonth(dayjs().startOf("month"))}>回到本月</Button>}
      />

      {/* 逾期横幅：通知菱形（橙色 = 需你行动） */}
      {overdue.length > 0 && (
        <div style={{ marginTop: 18 }}>
          <Notice
            title={`已逾期 ${overdue.length} 条`}
            sub={overdue
              .slice(0, 3)
              .map((t) => `「${t.title}」(${t.dueDay?.slice(5)})`)
              .join("、")}
            right={
              <Button variant="ghost" onClick={() => postpone.mutate()} disabled={postpone.isPending}>
                批量顺延到今天
              </Button>
            }
          />
        </div>
      )}

      {/* 月份切换 */}
      <div className="filter-bar">
        <div className="seg-ctl" style={{ alignItems: "center" }}>
          <button type="button" onClick={() => setMonth(month.subtract(1, "month"))} aria-label="上个月">
            <LeftOutlined style={{ fontSize: 11 }} />
          </button>
          <span className="mono" style={{ padding: "6px 12px", fontSize: "var(--fs-base)", color: "var(--text)" }}>
            {month.format("YYYY / MM")}
          </span>
          <button type="button" onClick={() => setMonth(month.add(1, "month"))} aria-label="下个月">
            <RightOutlined style={{ fontSize: 11 }} />
          </button>
        </div>
        <span className="mono" style={{ marginLeft: "auto", fontSize: "var(--fs-xs)", color: "var(--text-3)" }}>
          {calendar.data?.tasks.length ?? 0} 条任务
        </span>
      </div>

      {/* 月历网格 */}
      <section className="panel">
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", borderBottom: "1px solid var(--line)" }}>
          {WEEKDAYS.map((w, i) => (
            <div
              key={w}
              className="label-caps"
              style={{
                padding: "8px 6px",
                textAlign: "center",
                fontSize: "var(--fs-xs)",
                color: i >= 5 ? "var(--text-4)" : "var(--text-3)",
              }}
            >
              {w}
            </div>
          ))}
        </div>

        {calendar.isLoading ? (
          <Loading label="LOADING CALENDAR" />
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))" }}>
            {grid.map((d) => {
              const day = d.format("YYYY-MM-DD");
              const inMonth = d.month() === month.month();
              const isToday = day === today;
              const items = byDay.get(day) ?? [];
              const isDrop = dropHint === day;
              return (
                <div
                  key={day}
                  onDragOver={(e) => {
                    if (!dragTask) return;
                    e.preventDefault();
                    setDropHint(day);
                  }}
                  onDragLeave={() => setDropHint((cur) => (cur === day ? null : cur))}
                  onDrop={() => {
                    if (dragTask && dragTask.dueDay !== day) {
                      updateTask.mutate({ id: dragTask.id, body: { dueDay: day, title: dragTask.title } });
                      void message.success(`「${dragTask.title}」已改期到 ${d.format("M月D日")}`);
                    }
                    setDragTask(null);
                    setDropHint(null);
                  }}
                  className="cal-cell"
                  style={{
                    minHeight: 100,
                    padding: 6,
                    borderRight: "1px solid var(--line)",
                    borderBottom: "1px solid var(--line)",
                    background: isDrop ? "var(--yellow-bg)" : isToday ? "rgba(255,230,0,0.045)" : !inMonth ? "rgba(0,0,0,0.18)" : "transparent",
                    transition: "background var(--t-fast) var(--ease)",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <span
                      className="mono"
                      style={{
                        minWidth: 20,
                        height: 20,
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: "var(--fs-xs)",
                        fontWeight: isToday ? 600 : 400,
                        color: isToday ? "var(--bg)" : inMonth ? "var(--text-2)" : "var(--text-4)",
                        background: isToday ? "var(--yellow)" : "transparent",
                        padding: "0 4px",
                      }}
                    >
                      {d.date()}
                    </span>
                    <button
                      type="button"
                      aria-label={`在 ${d.format("M月D日")} 加任务`}
                      onClick={() => openQuickAdd(day)}
                      className="cal-add"
                      style={{
                        width: 18,
                        height: 18,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        border: 0,
                        background: "transparent",
                        color: "var(--text-4)",
                        cursor: "pointer",
                        opacity: 0,
                        transition: "opacity var(--t-fast) var(--ease), color var(--t-fast) var(--ease)",
                      }}
                    >
                      <PlusOutlined style={{ fontSize: 10 }} />
                    </button>
                  </div>

                  <div style={{ marginTop: 5, display: "flex", flexDirection: "column", gap: 3 }}>
                    {items.slice(0, 3).map((t) => {
                      const done = Boolean(t.doneAt);
                      const isOverdue = !done && t.dueDay != null && t.dueDay < today;
                      return (
                        <div
                          key={t.id}
                          draggable={!done}
                          onDragStart={() => setDragTask(t)}
                          onDragEnd={() => {
                            setDragTask(null);
                            setDropHint(null);
                          }}
                          onClick={() => openEditor(t)}
                          title={t.title}
                          style={{
                            padding: "2px 5px",
                            fontSize: "var(--fs-xs)",
                            lineHeight: 1.35,
                            cursor: "pointer",
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            color: done ? "var(--text-4)" : isOverdue ? "var(--orange)" : "var(--text-2)",
                            textDecoration: done ? "line-through" : "none",
                            background: done ? "transparent" : isOverdue ? "var(--orange-bg)" : "var(--surface-2)",
                            borderLeft: `2px solid ${done ? "var(--line-2)" : PRI_SHAPE[t.priority]}`,
                            opacity: dragTask?.id === t.id ? 0.5 : 1,
                            transition: "background var(--t-fast) var(--ease)",
                          }}
                        >
                          {t.title}
                        </div>
                      );
                    })}
                    {items.length > 3 && (
                      <button
                        type="button"
                        onClick={() => openQuickAdd(day)}
                        style={{
                          padding: 0,
                          border: 0,
                          background: "transparent",
                          textAlign: "left",
                          fontSize: "var(--fs-micro)",
                          color: "var(--text-4)",
                          cursor: "pointer",
                        }}
                      >
                        还有 {items.length - 3} 条…
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <div className="mono" style={{ marginTop: 10, fontSize: "var(--fs-xs)", color: "var(--text-4)" }}>
        拖动任务条到其他日期 = 改期 · 点击任务条 = 详情与备注 · 悬停某天点 + = 在这天加一条
      </div>

      {/* 当天快速加任务 */}
      <Modal
        title={quickDay ? `在 ${dayjs(quickDay).format("M月D日")} 加一条任务` : ""}
        open={quickDay != null}
        onCancel={() => setQuickDay(null)}
        onOk={() => void submitQuickAdd()}
        okText="加入"
        cancelText="取消"
        destroyOnHidden
        confirmLoading={createTask.isPending}
      >
        <Form form={form} layout="vertical">
          <Form.Item name="title" label="要做什么" rules={[{ required: true, message: "标题不能为空" }]}>
            <Input placeholder="比如：交房租" maxLength={200} onPressEnter={() => void submitQuickAdd()} />
          </Form.Item>
          <div className="grid grid-cols-2 gap-x-3">
            <Form.Item name="priority" label="优先级" initialValue="normal">
              <Segmented block options={TASK_PRIORITIES.map((p) => ({ value: p, label: TASK_PRIORITY_LABEL[p] }))} />
            </Form.Item>
            <Form.Item name="tag" label="标签">
              <AutoComplete options={tagOptions} placeholder="可选" maxLength={20} />
            </Form.Item>
          </div>
        </Form>
      </Modal>

      {/* 任务详情 / 编辑 */}
      <Modal
        title="任务详情"
        open={editing != null}
        onCancel={() => setEditing(null)}
        onOk={() => void submitEdit()}
        okText="保存"
        cancelText="取消"
        destroyOnHidden
        confirmLoading={updateTask.isPending}
        footer={
          editing ? (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <Popconfirm
                title="删除这条任务？"
                okText="删除"
                cancelText="取消"
                okButtonProps={{ danger: true }}
                onConfirm={() => removeTask.mutate(editing.id)}
              >
                <Button variant="danger" icon={<DeleteOutlined />}>删除</Button>
              </Popconfirm>
              <div style={{ display: "flex", gap: 8 }}>
                <Button variant="ghost" onClick={() => setEditing(null)}>取消</Button>
                <Button variant="primary" onClick={() => void submitEdit()}>保存</Button>
              </div>
            </div>
          ) : null
        }
      >
        {editing && (
          <>
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
              <Check checked={Boolean(editing.doneAt)} onChange={() => toggleTask.mutate(editing.id)} label="标记完成" />
              <span style={{ fontSize: "var(--fs-base)", color: "var(--text-2)" }}>
                {editing.doneAt ? "已完成" : "标记完成"}
              </span>
              {editing.doneAt && (
                <span className="mono" style={{ fontSize: "var(--fs-xs)", color: "var(--text-3)" }}>
                  完成于 {dayjs(editing.doneAt).format("M月D日 HH:mm")}
                </span>
              )}
              {editing.project && <Chip tone="blue">{editing.project.name}</Chip>}
            </div>
            <Form form={form} layout="vertical">
              <Form.Item name="title" label="标题" rules={[{ required: true, message: "标题不能为空" }]}>
                <Input maxLength={200} />
              </Form.Item>
              <div className="grid grid-cols-3 gap-x-3">
                <Form.Item name="priority" label="优先级">
                  <Select options={TASK_PRIORITIES.map((p) => ({ value: p, label: TASK_PRIORITY_LABEL[p] }))} />
                </Form.Item>
                <Form.Item name="tag" label="标签">
                  <AutoComplete options={tagOptions} placeholder="可选" maxLength={20} />
                </Form.Item>
                <Form.Item name="dueDay" label="截止日">
                  <DatePicker style={{ width: "100%" }} allowClear />
                </Form.Item>
              </div>
              <Form.Item name="notes" label="备注">
                <Input.TextArea rows={3} placeholder="补充细节（可选）" maxLength={2000} />
              </Form.Item>
            </Form>
          </>
        )}
      </Modal>
    </div>
  );
}
