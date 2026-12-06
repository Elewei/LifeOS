import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Button, DatePicker, Dropdown, Empty, Form, Input, InputNumber, Modal, Progress, Segmented, Spin, Tag, Typography } from "antd";
import { CheckOutlined, DeleteOutlined, EditOutlined, MoreOutlined, PauseOutlined, PlusOutlined, RollbackOutlined } from "@ant-design/icons";
import { GOAL_STATUSES, GOAL_STATUS_LABEL, type GoalStatus } from "@lifeos/shared";
import dayjs from "dayjs";
import { api } from "../lib/api";
import { deadlineLabel } from "../lib/format";
import type { Goal } from "../lib/types";
import { PageHeader } from "../components/PageHeader";

interface GoalFormValues {
  title: string;
  why?: string;
  targetValue: number;
  unit?: string;
  deadline?: dayjs.Dayjs | null;
}

const STAGE_TAG: Record<GoalStatus, { color: string; label: string }> = {
  active: { color: "green", label: GOAL_STATUS_LABEL.active },
  done: { color: "blue", label: GOAL_STATUS_LABEL.done },
  archived: { color: "default", label: GOAL_STATUS_LABEL.archived },
};

export function GoalsPage() {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [stageFilter, setStageFilter] = useState<"all" | GoalStatus>("all");
  const [editing, setEditing] = useState<Goal | null>(null);
  const [creating, setCreating] = useState(false);
  const [form] = Form.useForm<GoalFormValues>();
  const [bumpDraft, setBumpDraft] = useState<Record<number, number>>({});

  const goals = useQuery({ queryKey: ["goals"], queryFn: () => api.get<Goal[]>("/goals") });

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ["goals"] });
    void qc.invalidateQueries({ queryKey: ["overview"] });
  };

  const createGoal = useMutation({
    mutationFn: (body: Record<string, unknown>) => api.post("/goals", body),
    onSuccess: () => {
      invalidate();
      setCreating(false);
      void message.success("目标已立，慢慢靠近它");
    },
    onError: (e: Error) => void message.error(e.message),
  });
  const updateGoal = useMutation({
    mutationFn: ({ id, body }: { id: number; body: Record<string, unknown> }) => api.patch(`/goals/${id}`, body),
    onSuccess: () => {
      invalidate();
      setEditing(null);
      void message.success("已保存");
    },
    onError: (e: Error) => void message.error(e.message),
  });
  const bumpGoal = useMutation({
    mutationFn: ({ id, delta }: { id: number; delta: number }) => api.post<Goal>(`/goals/${id}/bump`, { delta }),
    onSuccess: (g: Goal) => {
      invalidate();
      setBumpDraft((d) => ({ ...d, [g.id]: 0 }));
      if (g.stage === "done") void message.success("🎉 目标达成！");
    },
    onError: (e: Error) => void message.error(e.message),
  });
  const removeGoal = useMutation({
    mutationFn: (id: number) => api.del(`/goals/${id}`),
    onSuccess: () => {
      invalidate();
      void message.success("已删除");
    },
  });

  const openEditor = (goal: Goal | null) => {
    if (goal) {
      setEditing(goal);
      form.setFieldsValue({
        title: goal.title,
        why: goal.why ?? undefined,
        targetValue: goal.targetValue,
        unit: goal.unit ?? undefined,
        deadline: goal.deadline ? dayjs(goal.deadline) : null,
      });
    } else {
      setCreating(true);
      form.setFieldsValue({ title: "", targetValue: 100, unit: undefined, deadline: null, why: undefined });
    }
  };

  const submitForm = async () => {
    const values = await form.validateFields();
    const body = {
      title: values.title,
      why: values.why || undefined,
      targetValue: values.targetValue,
      unit: values.unit || undefined,
      deadline: values.deadline ? (values.deadline as dayjs.Dayjs).format("YYYY-MM-DD") : undefined,
    };
    if (editing) updateGoal.mutate({ id: editing.id, body });
    else createGoal.mutate(body);
  };

  const visible = (goals.data ?? []).filter((g) => stageFilter === "all" || g.stage === stageFilter);

  return (
    <div>
      <PageHeader
        title="目标进度"
        description="把大目标拆成小进度，一天天靠近"
        extra={
          <>
            <Segmented
              value={stageFilter}
              onChange={(v) => setStageFilter(v as "all" | GoalStatus)}
              options={[
                { label: "全部", value: "all" },
                { label: "进行中", value: "active" },
                { label: "已达成", value: "done" },
                { label: "已搁置", value: "archived" },
              ]}
            />
            <Button type="primary" icon={<PlusOutlined />} onClick={() => openEditor(null)}>
              新建目标
            </Button>
          </>
        }
      />

      {goals.isLoading ? (
        <div className="py-16 text-center">
          <Spin />
        </div>
      ) : visible.length === 0 ? (
        <div className="card-modern mt-4">
          <Empty className="py-14" image={Empty.PRESENTED_IMAGE_SIMPLE} description="还没有目标，立一个吧" />
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {visible.map((g) => {
            const percent = Math.min(100, Math.round((g.progressValue / g.targetValue) * 100));
            const deadline = deadlineLabel(g.deadline);
            const delta = bumpDraft[g.id] ?? 0;
            return (
              <section key={g.id} className="card-modern card-hover flex flex-col p-5">
                <header className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Typography.Text strong className="!text-[15px]">
                        {g.title}
                      </Typography.Text>
                      {g.stage !== "active" && <Tag color={STAGE_TAG[g.stage].color}>{STAGE_TAG[g.stage].label}</Tag>}
                    </div>
                    {g.why && (
                      <Typography.Paragraph type="secondary" className="!mb-0 mt-1 text-xs" ellipsis={{ rows: 1 }}>
                        {g.why}
                      </Typography.Paragraph>
                    )}
                  </div>
                  <Dropdown
                    menu={{
                      items: [
                        { key: "edit", icon: <EditOutlined />, label: "编辑" },
                        ...(g.stage === "active"
                          ? [{ key: "done", icon: <CheckOutlined />, label: "标记达成" }]
                          : [{ key: "reactivate", icon: <RollbackOutlined />, label: "重新进行" }]),
                        ...(g.stage !== "archived"
                          ? [{ key: "archive", icon: <PauseOutlined />, label: "搁置" }]
                          : []),
                        { type: "divider" as const },
                        { key: "delete", icon: <DeleteOutlined />, label: "删除", danger: true },
                      ],
                      onClick: ({ key }) => {
                        if (key === "edit") openEditor(g);
                        if (key === "done") updateGoal.mutate({ id: g.id, body: { stage: "done" } });
                        if (key === "reactivate") updateGoal.mutate({ id: g.id, body: { stage: "active" } });
                        if (key === "archive") updateGoal.mutate({ id: g.id, body: { stage: "archived" } });
                        if (key === "delete") removeGoal.mutate(g.id);
                      },
                    }}
                  >
                    <Button type="text" size="small" icon={<MoreOutlined />} aria-label="更多操作" />
                  </Dropdown>
                </header>

                {/* 进度 */}
                <div className="mt-4">
                  <div className="mb-1.5 flex items-end justify-between">
                    <span className="tabular-nums text-2xl font-semibold">
                      {g.progressValue}
                      <span className="ml-1 text-sm font-normal text-neutral-400">
                        / {g.targetValue} {g.unit ?? ""}
                      </span>
                    </span>
                    <span className="tabular-nums text-[13px] font-medium" style={{ color: percent >= 100 ? "#10b981" : undefined }}>
                      {percent}%
                    </span>
                  </div>
                  <Progress
                    percent={percent}
                    showInfo={false}
                    size={["100%", 8]}
                    strokeColor={percent >= 100 ? "#10b981" : { from: "#34d399", to: "#059669" }}
                    trailColor="rgba(16,24,40,0.06)"
                  />
                </div>

                {/* deadline + 推进 */}
                <footer className="mt-4 flex items-center justify-between">
                  <Typography.Text type={deadline?.urgent ? "danger" : "secondary"} className="text-xs">
                    {deadline ? `⏳ ${deadline.text}` : "无截止日"}
                  </Typography.Text>
                  {g.stage === "active" && (
                    <div className="flex items-center gap-1.5">
                      <Button size="small" onClick={() => bumpGoal.mutate({ id: g.id, delta: 1 })}>
                        +1
                      </Button>
                      <InputNumber
                        size="small"
                        value={delta || undefined}
                        placeholder="±N"
                        onChange={(v) => setBumpDraft((d) => ({ ...d, [g.id]: v ?? 0 }))}
                        style={{ width: 64 }}
                      />
                      <Button
                        size="small"
                        type="primary"
                        ghost
                        disabled={!delta}
                        onClick={() => bumpGoal.mutate({ id: g.id, delta: delta || 0 })}
                      >
                        推进
                      </Button>
                    </div>
                  )}
                </footer>
              </section>
            );
          })}
        </div>
      )}

      {/* 新建/编辑弹窗 */}
      <Modal
        title={editing ? "编辑目标" : "新建目标"}
        open={creating || Boolean(editing)}
        onCancel={() => {
          setCreating(false);
          setEditing(null);
        }}
        onOk={() => void submitForm()}
        okText={editing ? "保存" : "创建"}
        cancelText="取消"
        destroyOnHidden
        confirmLoading={createGoal.isPending || updateGoal.isPending}
      >
        <Form form={form} layout="vertical" className="!pt-2">
          <Form.Item name="title" label="目标" rules={[{ required: true, message: "标题不能为空" }]}>
            <Input placeholder="比如：今年读完 12 本书" maxLength={120} />
          </Form.Item>
          <Form.Item name="why" label="为什么想做">
            <Input.TextArea rows={2} placeholder="给自己的理由（可选）" maxLength={500} />
          </Form.Item>
          <div className="grid grid-cols-3 gap-x-3">
            <Form.Item name="targetValue" label="目标值" rules={[{ required: true }]}>
              <InputNumber min={1} style={{ width: "100%" }} />
            </Form.Item>
            <Form.Item name="unit" label="单位">
              <Input placeholder="本 / km / 元" maxLength={10} />
            </Form.Item>
            <Form.Item name="deadline" label="截止日">
              <DatePicker style={{ width: "100%" }} />
            </Form.Item>
          </div>
        </Form>
      </Modal>
    </div>
  );
}
