import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  App,
  AutoComplete,
  Button,
  Checkbox,
  DatePicker,
  Empty,
  Form,
  Input,
  Modal,
  Popconfirm,
  Segmented,
  Select,
  Skeleton,
  Tag,
  Typography,
} from "antd";
import { DeleteOutlined, LeftOutlined, PlusOutlined, RightOutlined } from "@ant-design/icons";
import { TASK_PRIORITIES, TASK_PRIORITY_LABEL, TASK_TAG_SUGGESTIONS } from "@lifeos/shared";
import dayjs from "dayjs";
import { api } from "../lib/api";
import { todayStr } from "../lib/format";
import type { Task, TaskCalendar } from "../lib/types";
import { PageHeader } from "../components/PageHeader";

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

const PRIORITY_DOT: Record<"low" | "normal" | "high", string> = {
  high: "#f97316",
  normal: "#3b82f6",
  low: "#a3a3a3",
};

const WEEKDAYS = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];

/** 月历网格：从周一开始的 6×7 = 42 格 */
function buildGrid(month: dayjs.Dayjs): dayjs.Dayjs[] {
  const first = month.startOf("month");
  const offset = (first.day() + 6) % 7; // 周一 = 0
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
  const [quickDay, setQuickDay] = useState<string | null>(null); // 点某天快速加任务
  const [form] = Form.useForm<TaskFormValues>();
  const today = todayStr();

  const monthKey = month.format("YYYY-MM");
  const calendar = useQuery({
    queryKey: ["tasks-calendar", monthKey],
    queryFn: () => api.get<TaskCalendar>(`/tasks/calendar?month=${monthKey}`),
  });

  const tags = useQuery({ queryKey: ["task-tags"], queryFn: () => api.get<string[]>("/tasks/tags") });
  const tagOptions = useMemo(() => {
    const merged = [...TASK_TAG_SUGGESTIONS, ...(tags.data ?? [])];
    return [...new Set(merged)].map((t) => ({ value: t }));
  }, [tags.data]);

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
    onError: (e: Error) => void message.error(e.message),
  });

  /** 按 dueDay 分组：日历格渲染用 */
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
      <PageHeader
        title="任务日历"
        description="任务按截止日铺在月历上，哪天堆多了一眼可见；拖到别的日期即改期"
        extra={
          <Button onClick={() => setMonth(dayjs().startOf("month"))}>回到本月</Button>
        }
      />

      {/* 逾期横幅：一键批量顺延 */}
      {overdue.length > 0 && (
        <div
          className="mt-4 flex flex-wrap items-center gap-2 rounded-xl px-4 py-3 text-[13px]"
          style={{ background: "rgba(239,68,68,0.08)", color: "#dc2626" }}
        >
          <span>
            已逾期 {overdue.length} 条：
            {overdue
              .slice(0, 3)
              .map((t) => `「${t.title}」(${t.dueDay?.slice(5)})`)
              .join("、")}
            {overdue.length > 3 && "…"}
          </span>
          <Button size="small" danger ghost className="!ml-auto" loading={postpone.isPending} onClick={() => postpone.mutate()}>
            批量顺延到今天
          </Button>
        </div>
      )}

      {/* 月份切换 */}
      <div className="mt-4 flex items-center gap-2">
        <Button type="text" icon={<LeftOutlined />} aria-label="上个月" onClick={() => setMonth(month.subtract(1, "month"))} />
        <Typography.Text strong className="!text-[16px]">
          {month.format("YYYY 年 M 月")}
        </Typography.Text>
        <Button type="text" icon={<RightOutlined />} aria-label="下个月" onClick={() => setMonth(month.add(1, "month"))} />
        {calendar.isFetching && <Skeleton.Button size="small" active style={{ width: 24 }} />}
      </div>

      {/* 月历网格 */}
      <div className="card-modern mt-3 overflow-hidden p-0">
        <div className="grid grid-cols-7 border-b border-black/5 dark:border-white/5">
          {WEEKDAYS.map((w, i) => (
            <div
              key={w}
              className={`px-2 py-2 text-center text-xs ${i >= 5 ? "text-neutral-400" : "text-neutral-500 dark:text-neutral-400"}`}
            >
              {w}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {calendar.isLoading
            ? Array.from({ length: 42 }, (_, i) => (
                <div key={i} className="min-h-24 border-b border-r border-black/5 p-1.5 dark:border-white/5">
                  <Skeleton.Node active style={{ width: "100%", height: 60 }} />
                </div>
              ))
            : grid.map((d) => {
                const day = d.format("YYYY-MM-DD");
                const inMonth = d.month() === month.month();
                const isToday = day === today;
                const items = byDay.get(day) ?? [];
                const weekend = d.day() === 0 || d.day() === 6;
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
                        // 拖拽只改 dueDay，其余字段保持不变
                        updateTask.mutate({ id: dragTask.id, body: { dueDay: day, title: dragTask.title } });
                        void message.success(`「${dragTask.title}」已改期到 ${d.format("M月D日")}`);
                      }
                      setDragTask(null);
                      setDropHint(null);
                    }}
                    className="group relative min-h-24 border-b border-r border-black/5 p-1.5 transition last:border-r-0 dark:border-white/5"
                    style={{
                      background: dropHint === day
                        ? "rgba(16,185,129,0.10)"
                        : isToday
                          ? "rgba(16,185,129,0.05)"
                          : !inMonth
                            ? "rgba(16,24,40,0.02)"
                            : undefined,
                    }}
                  >
                    <div className="flex items-center justify-between px-0.5">
                      <span
                        className={`tabular-nums text-xs ${
                          isToday
                            ? "flex h-5 w-5 items-center justify-center rounded-full font-semibold text-white"
                            : inMonth
                              ? weekend
                                ? "text-neutral-400"
                                : "text-neutral-600 dark:text-neutral-300"
                              : "text-neutral-300 dark:text-neutral-600"
                        }`}
                        style={isToday ? { background: "#10b981" } : undefined}
                      >
                        {d.date()}
                      </span>
                      <button
                        type="button"
                        aria-label={`在 ${d.format("M月D日")} 加任务`}
                        onClick={() => openQuickAdd(day)}
                        className="flex h-5 w-5 items-center justify-center rounded-md text-neutral-300 opacity-0 transition hover:bg-black/5 hover:text-neutral-600 group-hover:opacity-100 dark:hover:bg-white/10 dark:hover:text-neutral-300"
                      >
                        <PlusOutlined className="text-[11px]" />
                      </button>
                    </div>
                    {/* 任务条 */}
                    <div className="mt-1 flex flex-col gap-1">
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
                            className={`cursor-pointer truncate rounded-md px-1.5 py-[3px] text-[11px] leading-tight transition hover:brightness-95 ${
                              done ? "text-neutral-400 line-through" : isOverdue ? "text-red-600 dark:text-red-400" : "text-neutral-700 dark:text-neutral-200"
                            }`}
                            style={{
                              background: done
                                ? "rgba(16,24,40,0.04)"
                                : isOverdue
                                  ? "rgba(239,68,68,0.10)"
                                  : dragTask?.id === t.id
                                    ? "rgba(16,185,129,0.18)"
                                    : "rgba(16,185,129,0.10)",
                              opacity: dragTask?.id === t.id ? 0.5 : 1,
                            }}
                            title={t.title}
                          >
                            <span
                              className="mr-1 inline-block h-1.5 w-1.5 rounded-full align-middle"
                              style={{ background: PRIORITY_DOT[t.priority] }}
                            />
                            {t.title}
                          </div>
                        );
                      })}
                      {items.length > 3 && (
                        <button
                          type="button"
                          onClick={() => openQuickAdd(day)}
                          className="px-1 text-left text-[11px] text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300"
                        >
                          还有 {items.length - 3} 条…
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
        </div>
      </div>
      <Typography.Text type="secondary" className="mt-2 block text-xs">
        拖动任务条到其他日期 = 改期 · 点击任务条 = 详情与备注 · 点某天的 + = 在这天加一条任务
      </Typography.Text>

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
        <Form form={form} layout="vertical" className="!pt-2">
          <Form.Item name="title" label="要做什么" rules={[{ required: true, message: "标题不能为空" }]}>
            <Input placeholder="比如：交房租" maxLength={200} onPressEnter={() => void submitQuickAdd()} />
          </Form.Item>
          <div className="grid grid-cols-2 gap-x-3">
            <Form.Item name="priority" label="优先级" initialValue="normal">
              <Segmented
                block
                options={TASK_PRIORITIES.map((p) => ({ value: p, label: TASK_PRIORITY_LABEL[p] }))}
              />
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
            <div className="flex items-center justify-between">
              <Popconfirm
                title="删除这条任务？"
                okText="删除"
                cancelText="取消"
                okButtonProps={{ danger: true }}
                onConfirm={() => removeTask.mutate(editing.id)}
              >
                <Button danger type="text" icon={<DeleteOutlined />}>删除</Button>
              </Popconfirm>
              <div className="flex items-center gap-2">
                <Button onClick={() => setEditing(null)}>取消</Button>
                <Button type="primary" onClick={() => void submitEdit()}>保存</Button>
              </div>
            </div>
          ) : null
        }
      >
        {editing && (
          <>
            <div className="mb-3 flex items-center gap-3">
              <Checkbox checked={Boolean(editing.doneAt)} onChange={() => toggleTask.mutate(editing.id)}>
                {editing.doneAt ? "已完成" : "标记完成"}
              </Checkbox>
              {editing.doneAt && (
                <Typography.Text type="secondary" className="text-xs">
                  完成于 {dayjs(editing.doneAt).format("M月D日 HH:mm")}
                </Typography.Text>
              )}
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

/** 空月历提示（当月完全没有任务且无逾期时，格子里不留空话，仅在底部展示说明） */
export function CalendarEmptyHint() {
  return <Empty className="py-12" image={Empty.PRESENTED_IMAGE_SIMPLE} description="这个月还没有带截止日的任务" />;
}
