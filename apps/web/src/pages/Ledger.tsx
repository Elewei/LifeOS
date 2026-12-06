import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Button, DatePicker, Empty, Form, Input, InputNumber, Modal, Popconfirm, Segmented, Select, Spin, Tag, Typography } from "antd";
import { DeleteOutlined, EditOutlined, LeftOutlined, PlusOutlined, RightOutlined } from "@ant-design/icons";
import { LEDGER_CATEGORY_EMOJI, localMonth, shiftMonth } from "@lifeos/shared";
import dayjs from "dayjs";
import { api } from "../lib/api";
import { prettyDay, yuan } from "../lib/format";
import type { LedgerEntry, LedgerSummary, Project } from "../lib/types";
import { PageHeader } from "../components/PageHeader";

interface EntryFormValues {
  kind: "expense" | "income";
  amount: number;
  category: string;
  day: dayjs.Dayjs;
  memo?: string;
  projectId?: number | null;
}

/** 手绘 6 个月趋势：收入/支出双柱 */
function TrendBars({ trend }: { trend: LedgerSummary["trend"] }) {
  const max = Math.max(1, ...trend.map((t) => Math.max(t.incomeYuan, t.expenseYuan)));
  return (
    <div className="flex items-end justify-between gap-2 px-1">
      {trend.map((t) => (
        <div key={t.month} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
          <div className="flex h-28 w-full items-end justify-center gap-1">
            <div
              title={`收入 ${yuan(t.incomeYuan)}`}
              className="w-2.5 rounded-t-[4px] transition-all"
              style={{ height: `${(t.incomeYuan / max) * 100}%`, minHeight: 3, background: "#10b981" }}
            />
            <div
              title={`支出 ${yuan(t.expenseYuan)}`}
              className="w-2.5 rounded-t-[4px] transition-all"
              style={{ height: `${(t.expenseYuan / max) * 100}%`, minHeight: 3, background: "#f59e0b" }}
            />
          </div>
          <span className="text-[11px] text-neutral-500">{t.month.slice(5)}月</span>
        </div>
      ))}
    </div>
  );
}

export function LedgerPage() {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [month, setMonth] = useState(localMonth());
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<LedgerEntry | null>(null);
  const [projectFilter, setProjectFilter] = useState<string | undefined>();
  const [form] = Form.useForm<EntryFormValues>();

  const entries = useQuery({
    queryKey: ["ledger", month, projectFilter],
    queryFn: () =>
      api.get<LedgerEntry[]>(
        `/ledger?month=${month}${projectFilter ? `&projectId=${encodeURIComponent(projectFilter)}` : ""}`,
      ),
  });
  const summary = useQuery({
    queryKey: ["ledger-summary", month],
    queryFn: () => api.get<LedgerSummary>(`/ledger/summary?month=${month}`),
  });
  const projects = useQuery({ queryKey: ["projects"], queryFn: () => api.get<Project[]>("/projects") });

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ["ledger"] });
    void qc.invalidateQueries({ queryKey: ["overview"] });
    void qc.invalidateQueries({ queryKey: ["projects"] });
  };

  const createEntry = useMutation({
    mutationFn: (body: Record<string, unknown>) => api.post("/ledger", body),
    onSuccess: () => {
      invalidate();
      setCreating(false);
      void message.success("已记一笔");
    },
    onError: (e: Error) => void message.error(e.message),
  });
  const updateEntry = useMutation({
    mutationFn: ({ id, body }: { id: number; body: Record<string, unknown> }) => api.patch(`/ledger/${id}`, body),
    onSuccess: () => {
      invalidate();
      setEditing(null);
      void message.success("已保存");
    },
    onError: (e: Error) => void message.error(e.message),
  });
  const removeEntry = useMutation({
    mutationFn: (id: number) => api.del(`/ledger/${id}`),
    onSuccess: () => {
      invalidate();
      void message.success("已删除");
    },
  });

  const kind = Form.useWatch("kind", form) ?? "expense";
  const categoryOptions = useMemo(() => {
    const list = summary.data?.categories[kind] ?? [];
    return list.map((c) => ({ value: c, label: `${LEDGER_CATEGORY_EMOJI[c] ?? "📦"} ${c}` }));
  }, [summary.data, kind]);

  const submitForm = async () => {
    const values = await form.validateFields();
    const body = {
      kind: values.kind,
      amount: values.amount,
      category: values.category,
      day: values.day.format("YYYY-MM-DD"),
      memo: values.memo || null,
      projectId: values.projectId ?? null,
    };
    if (editing) updateEntry.mutate({ id: editing.id, body });
    else createEntry.mutate(body);
  };

  const openCreate = () => {
    setEditing(null);
    setCreating(true);
    form.setFieldsValue({
      kind: "expense",
      amount: undefined,
      category: undefined,
      day: dayjs(),
      memo: undefined,
      projectId: projectFilter && projectFilter !== "none" ? Number(projectFilter) : null,
    });
  };

  const openEdit = (e: LedgerEntry) => {
    setCreating(false);
    setEditing(e);
    form.setFieldsValue({
      kind: e.kind,
      amount: e.cents / 100,
      category: e.category,
      day: dayjs(e.spentOn),
      memo: e.memo ?? undefined,
      projectId: e.projectId ?? null,
    });
  };

  const stepMonth = (delta: number) => setMonth((m) => shiftMonth(m, delta));

  return (
    <div>
      <PageHeader
        title="记账"
        description="看清钱去哪儿了，预算才有依据"
        extra={
          <>
            <div className="card-modern flex items-center">
              <Button type="text" size="small" icon={<LeftOutlined />} onClick={() => stepMonth(-1)} aria-label="上一月" />
              <Typography.Text strong className="px-2 text-[13px]">
                {month.replace("-", " / ")}
              </Typography.Text>
              <Button
                type="text"
                size="small"
                icon={<RightOutlined />}
                onClick={() => stepMonth(1)}
                disabled={month >= localMonth()}
                aria-label="下一月"
              />
            </div>
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
              记一笔
            </Button>
          </>
        }
      />

      {summary.isLoading || entries.isLoading ? (
        <div className="py-16 text-center">
          <Spin />
        </div>
      ) : (
        <>
          {/* 三张汇总卡 */}
          <div className="mt-4 grid grid-cols-3 gap-4">
            <section className="card-modern p-5">
              <div className="text-xs text-neutral-500">本月收入</div>
              <div className="tabular-nums mt-1.5 text-2xl font-semibold" style={{ color: "#10b981" }}>
                {yuan(summary.data?.incomeYuan ?? 0)}
              </div>
            </section>
            <section className="card-modern p-5">
              <div className="text-xs text-neutral-500">本月支出</div>
              <div className="tabular-nums mt-1.5 text-2xl font-semibold" style={{ color: "#f59e0b" }}>
                {yuan(summary.data?.expenseYuan ?? 0)}
              </div>
            </section>
            <section className="card-modern p-5">
              <div className="text-xs text-neutral-500">结余</div>
              <div
                className="tabular-nums mt-1.5 text-2xl font-semibold"
                style={{ color: (summary.data?.balanceYuan ?? 0) >= 0 ? "inherit" : "#ef4444" }}
              >
                {yuan(summary.data?.balanceYuan ?? 0)}
              </div>
            </section>
          </div>

          {/* 分类占比 + 趋势 */}
          <div className="mt-4 grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
            <section className="card-modern p-5">
              <header className="mb-4">
                <Typography.Text strong className="text-[15px]">
                  支出分类
                </Typography.Text>
              </header>
              {(summary.data?.byCategory ?? []).length === 0 ? (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="本月还没有支出记录" />
              ) : (
                <ul className="flex flex-col gap-3">
                  {(summary.data?.byCategory ?? []).slice(0, 8).map((c) => (
                    <li key={c.category}>
                      <div className="mb-1 flex items-center justify-between text-[13px]">
                        <span className="font-medium">
                          {LEDGER_CATEGORY_EMOJI[c.category] ?? "📦"} {c.category}
                        </span>
                        <span className="tabular-nums text-neutral-500">
                          {yuan(c.yuan)} · {(c.share * 100).toFixed(0)}%
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-black/5 dark:bg-white/10">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${Math.max(2, c.share * 100)}%`, background: "linear-gradient(90deg,#34d399,#059669)" }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="card-modern p-5">
              <header className="mb-2 flex items-center justify-between">
                <Typography.Text strong className="text-[15px]">
                  近 6 个月趋势
                </Typography.Text>
                <span className="flex items-center gap-3 text-xs text-neutral-500">
                  <span className="flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-sm" style={{ background: "#10b981" }} />
                    收入
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-sm" style={{ background: "#f59e0b" }} />
                    支出
                  </span>
                </span>
              </header>
              <TrendBars trend={summary.data?.trend ?? []} />
            </section>
          </div>

          {/* 流水列表 */}
          <section className="card-modern mt-4 overflow-hidden px-2 py-1">
            <header className="flex flex-wrap items-center justify-between gap-3 px-3 pb-1 pt-3">
              <Typography.Text strong className="text-[15px]">
                流水明细（{(entries.data ?? []).length} 笔）
              </Typography.Text>
              <Select
                allowClear
                placeholder="按项目筛选"
                style={{ minWidth: 160 }}
                value={projectFilter}
                onChange={setProjectFilter}
                options={[
                  { label: "未挂项目", value: "none" },
                  ...(projects.data ?? []).map((p) => ({ label: p.name, value: String(p.id) })),
                ]}
              />
            </header>
            {(entries.data ?? []).length === 0 ? (
              <Empty className="py-10" image={Empty.PRESENTED_IMAGE_SIMPLE} description="本月还没有记录" />
            ) : (
              <ul className="divide-y divide-black/5 pb-2 dark:divide-white/5">
                {(entries.data ?? []).map((e) => (
                  <li key={e.id} className="group flex items-center gap-3 px-3 py-2.5">
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg text-base" style={{ background: e.kind === "income" ? "#10b9811a" : "#f59e0b1a" }}>
                      {LEDGER_CATEGORY_EMOJI[e.category] ?? (e.kind === "income" ? "💰" : "📦")}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-[14px]">
                        {e.category}
                        {e.project && <Tag color="cyan" className="!ml-2 !mr-0">{e.project.name}</Tag>}
                        {e.memo && <span className="ml-2 text-xs text-neutral-500">{e.memo}</span>}
                      </div>
                      <div className="text-xs text-neutral-400">{prettyDay(e.spentOn)}</div>
                    </div>
                    <Typography.Text
                      strong
                      className="tabular-nums !text-[15px]"
                      style={{ color: e.kind === "income" ? "#10b981" : "inherit" }}
                    >
                      {e.kind === "income" ? "+" : "-"}
                      {yuan(e.cents / 100, false)}
                    </Typography.Text>
                    <Button
                      type="text"
                      size="small"
                      icon={<EditOutlined />}
                      className="opacity-0 transition group-hover:opacity-100"
                      onClick={() => openEdit(e)}
                      aria-label="编辑"
                    />
                    <Popconfirm
                      title="删除这笔记录？"
                      okText="删除"
                      cancelText="取消"
                      okButtonProps={{ danger: true }}
                      onConfirm={() => removeEntry.mutate(e.id)}
                    >
                      <Button
                        type="text"
                        size="small"
                        danger
                        icon={<DeleteOutlined />}
                        className="opacity-0 transition group-hover:opacity-100"
                        aria-label="删除"
                      />
                    </Popconfirm>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      {/* 记一笔 / 编辑弹窗 */}
      <Modal
        title={editing ? "编辑这笔记录" : "记一笔"}
        open={creating || Boolean(editing)}
        onCancel={() => {
          setCreating(false);
          setEditing(null);
        }}
        onOk={() => void submitForm()}
        okText={editing ? "保存" : "保存"}
        cancelText="取消"
        destroyOnHidden
        confirmLoading={createEntry.isPending || updateEntry.isPending}
      >
        <Form form={form} layout="vertical" className="!pt-2">
          <Form.Item name="kind" label="类型" initialValue="expense">
            <Segmented
              block
              options={[
                { label: "支出", value: "expense" },
                { label: "收入", value: "income" },
              ]}
            />
          </Form.Item>
          <div className="grid grid-cols-2 gap-x-3">
            <Form.Item name="amount" label="金额（元）" rules={[{ required: true, message: "请输入金额" }]}>
              <InputNumber min={0.01} max={9999999} step={0.5} style={{ width: "100%" }} placeholder="0.00" />
            </Form.Item>
            <Form.Item name="day" label="日期" initialValue={dayjs()} rules={[{ required: true }]}>
              <DatePicker style={{ width: "100%" }} allowClear={false} />
            </Form.Item>
          </div>
          <Form.Item name="category" label="分类" rules={[{ required: true, message: "请选择分类" }]}>
            <Select options={categoryOptions} placeholder="选择分类" showSearch />
          </Form.Item>
          <Form.Item name="projectId" label="所属项目（可选）">
            <Select
              allowClear
              placeholder="挂到某个项目下，用于按项目看收支"
              options={(projects.data ?? []).map((p) => ({ label: p.name, value: p.id }))}
            />
          </Form.Item>
          <Form.Item name="memo" label="备注">
            <Input placeholder="和谁、买了什么（可选）" maxLength={200} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
