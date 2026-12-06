import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { App, AutoComplete, Button, Dropdown, Empty, Form, Input, InputNumber, Modal, Popconfirm, Select, Spin, Typography } from "antd";
import { DeleteOutlined, EditOutlined, MoreOutlined, PlusOutlined } from "@ant-design/icons";
import { HABIT_CADENCES, HABIT_CADENCE_LABEL, localDay } from "@lifeos/shared";
import { api } from "../lib/api";
import type { HabitItem } from "../lib/types";
import { PageHeader } from "../components/PageHeader";

interface HabitFormValues {
  name: string;
  emoji: string;
  accent: string;
  cadence: "daily" | "weekly";
  weeklyGoal?: number | null;
}

const EMOJI_CHOICES = ["🌅", "📖", "💧", "🏃", "🧘", "💪", "🥗", "🌙", "✍️", "🎸", "🧹", "🗓️", "💊", "🌱"];
const ACCENT_CHOICES = ["#10b981", "#f59e0b", "#6366f1", "#ec4899", "#3b82f6", "#ef4444", "#8b5cf6", "#14b8a6"];

/** 近 28 天的日期列表（升序，最后一个是今天） */
function last28Days(): string[] {
  const out: string[] = [];
  for (let i = 27; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    out.push(localDay(d));
  }
  return out;
}

export function HabitsPage() {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [editing, setEditing] = useState<HabitItem | null>(null);
  const [creating, setCreating] = useState(false);
  const [form] = Form.useForm<HabitFormValues>();

  const habits = useQuery({ queryKey: ["habits"], queryFn: () => api.get<HabitItem[]>("/habits") });

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ["habits"] });
    void qc.invalidateQueries({ queryKey: ["overview"] });
  };

  const toggleCheck = useMutation({
    mutationFn: ({ id, day }: { id: number; day?: string }) => api.post(`/habits/${id}/checks`, day ? { day } : {}),
    onSuccess: invalidate,
    onError: (e: Error) => void message.error(e.message),
  });
  const createHabit = useMutation({
    mutationFn: (body: HabitFormValues) => api.post("/habits", body),
    onSuccess: () => {
      invalidate();
      setCreating(false);
      void message.success("习惯已建立，从今天开始");
    },
    onError: (e: Error) => void message.error(e.message),
  });
  const updateHabit = useMutation({
    mutationFn: ({ id, body }: { id: number; body: Partial<HabitFormValues> }) => api.patch(`/habits/${id}`, body),
    onSuccess: () => {
      invalidate();
      setEditing(null);
      void message.success("已保存");
    },
    onError: (e: Error) => void message.error(e.message),
  });
  const removeHabit = useMutation({
    mutationFn: (id: number) => api.del(`/habits/${id}`),
    onSuccess: () => {
      invalidate();
      void message.success("已删除（含打卡记录）");
    },
  });

  const openEditor = (habit: HabitItem | null) => {
    if (habit) {
      setEditing(habit);
      form.setFieldsValue({
        name: habit.name,
        emoji: habit.emoji,
        accent: habit.accent,
        cadence: habit.cadence,
        weeklyGoal: habit.weeklyGoal ?? 3,
      });
    } else {
      setCreating(true);
      form.setFieldsValue({ name: "", emoji: "🌱", accent: "#10b981", cadence: "daily", weeklyGoal: 3 });
    }
  };

  const submitForm = async () => {
    const values = await form.validateFields();
    const body: HabitFormValues = {
      ...values,
      weeklyGoal: values.cadence === "weekly" ? (values.weeklyGoal ?? 3) : undefined,
    };
    if (editing) updateHabit.mutate({ id: editing.id, body });
    else createHabit.mutate(body);
  };

  const days = last28Days();
  const today = localDay();
  const cadence = Form.useWatch("cadence", form);

  return (
    <div>
      <PageHeader
        title="习惯打卡"
        description="小小的坚持，看得见的连击"
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={() => openEditor(null)}>
            新建习惯
          </Button>
        }
      />

      {habits.isLoading ? (
        <div className="py-16 text-center">
          <Spin />
        </div>
      ) : (habits.data ?? []).length === 0 ? (
        <div className="card-modern mt-4">
          <Empty className="py-14" image={Empty.PRESENTED_IMAGE_SIMPLE} description="还没有习惯，建一个吧" />
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {(habits.data ?? []).map((h) => {
            const checkedSet = new Set(h.recentDays);
            return (
              <section key={h.id} className="card-modern card-hover p-5">
                <header className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <span
                      className="flex h-11 w-11 items-center justify-center rounded-xl text-xl"
                      style={{ background: `${h.accent}1a` }}
                    >
                      {h.emoji}
                    </span>
                    <div>
                      <Typography.Text strong className="!text-[15px]">
                        {h.name}
                      </Typography.Text>
                      <div className="mt-0.5 text-xs text-neutral-500">
                        {HABIT_CADENCE_LABEL[h.cadence]}
                        {h.cadence === "weekly" ? ` · 每周 ${h.weeklyGoal} 次` : ""}
                      </div>
                    </div>
                  </div>
                  <Dropdown
                    menu={{
                      items: [
                        { key: "edit", icon: <EditOutlined />, label: "编辑" },
                        { key: "delete", icon: <DeleteOutlined />, label: "删除", danger: true },
                      ],
                      onClick: ({ key }) => {
                        if (key === "edit") openEditor(h);
                        if (key === "delete") removeHabit.mutate(h.id);
                      },
                    }}
                  >
                    <Button type="text" size="small" icon={<MoreOutlined />} aria-label="更多操作" />
                  </Dropdown>
                </header>

                {/* 状态行 */}
                <div className="mt-4 flex items-center justify-between">
                  {h.cadence === "daily" ? (
                    <div className="text-[13px]">
                      {h.streak > 0 ? (
                        <span>
                          <span style={{ color: h.accent }}>🔥 连续 {h.streak} 天</span>
                        </span>
                      ) : (
                        <span className="text-neutral-500">今天开始，从 1 做起</span>
                      )}
                      <span className="ml-3 text-neutral-400">本月 {h.monthCount} 次</span>
                    </div>
                  ) : (
                    <div className="text-[13px]">
                      <span style={{ color: h.accent }}>本周 {h.weekCount}/{h.weeklyGoal ?? 3}</span>
                      <span className="ml-3 text-neutral-400">本月 {h.monthCount} 次</span>
                    </div>
                  )}
                  <Button
                    type={h.checkedToday ? "default" : "primary"}
                    size="small"
                    onClick={() => toggleCheck.mutate({ id: h.id })}
                    loading={toggleCheck.isPending && toggleCheck.variables?.id === h.id}
                  >
                    {h.checkedToday ? "已打卡 ✓" : "打卡"}
                  </Button>
                </div>

                {/* 28 天日历条 */}
                <div className="mt-4 flex items-end justify-between gap-[3px]">
                  {days.map((d) => {
                    const checked = checkedSet.has(d);
                    const isToday = d === today;
                    return (
                      <Popconfirm
                        key={d}
                        title={`${checked ? "取消这一天" : "补打卡"} ${d.slice(5)}？`}
                        okText="确定"
                        cancelText="算了"
                        onConfirm={() => toggleCheck.mutate({ id: h.id, day: d })}
                      >
                        <button
                          type="button"
                          aria-label={`${d} ${checked ? "已打卡" : "未打卡"}`}
                          className="h-6 flex-1 rounded-[4px] transition hover:opacity-80"
                          style={{
                            background: checked ? h.accent : isToday ? `${h.accent}30` : "rgba(16,24,40,0.06)",
                            outline: isToday ? `1px solid ${h.accent}88` : undefined,
                          }}
                        />
                      </Popconfirm>
                    );
                  })}
                </div>
                <div className="mt-2 flex justify-between text-[11px] text-neutral-400">
                  <span>28 天前</span>
                  <span>今天</span>
                </div>
              </section>
            );
          })}
        </div>
      )}

      <Modal
        title={editing ? "编辑习惯" : "新建习惯"}
        open={creating || Boolean(editing)}
        onCancel={() => {
          setCreating(false);
          setEditing(null);
        }}
        onOk={() => void submitForm()}
        okText={editing ? "保存" : "创建"}
        cancelText="取消"
        destroyOnHidden
        confirmLoading={createHabit.isPending || updateHabit.isPending}
      >
        <Form form={form} layout="vertical" className="!pt-2">
          <Form.Item name="name" label="名称" rules={[{ required: true, message: "名称不能为空" }]}>
            <Input placeholder="比如：早起 7:00" maxLength={60} />
          </Form.Item>
          <Form.Item name="emoji" label="图标">
            <Select>
              {EMOJI_CHOICES.map((e) => (
                <Select.Option key={e} value={e}>
                  <span className="text-lg">{e}</span>
                </Select.Option>
              ))}
            </Select>
          </Form.Item>
          <Form.Item name="accent" label="主题色">
            <Select>
              {ACCENT_CHOICES.map((c) => (
                <Select.Option key={c} value={c}>
                  <span className="inline-flex items-center gap-2">
                    <span className="h-4 w-4 rounded-full" style={{ background: c }} />
                    {c}
                  </span>
                </Select.Option>
              ))}
            </Select>
          </Form.Item>
          <div className="grid grid-cols-2 gap-x-3">
            <Form.Item name="cadence" label="节奏" initialValue="daily">
              <Select options={HABIT_CADENCES.map((c) => ({ value: c, label: HABIT_CADENCE_LABEL[c] }))} />
            </Form.Item>
            {cadence === "weekly" && (
              <Form.Item name="weeklyGoal" label="每周目标（次）">
                <InputNumber min={1} max={7} style={{ width: "100%" }} />
              </Form.Item>
            )}
          </div>
        </Form>
      </Modal>
    </div>
  );
}
