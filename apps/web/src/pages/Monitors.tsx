import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  App,
  Button,
  DatePicker,
  Drawer,
  Dropdown,
  Empty,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Popover,
  Segmented,
  Select,
  Skeleton,
  Space,
  Statistic,
  Tag,
  Tooltip,
  Typography,
} from "antd";
import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  CloudDownloadOutlined,
  DeleteOutlined,
  EditOutlined,
  MinusOutlined,
  MoreOutlined,
  PlusOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import { api } from "../lib/api";
import { formatValueOf } from "../lib/monitor-format";
import type { MonitorHistory, MonitorItem, MonitorSignal } from "../lib/types";
import { LineChart, Sparkline } from "../components/LineChart";
import { PageHeader } from "../components/PageHeader";

interface MonitorFormValues {
  name: string;
  emoji: string;
  unit?: string;
  rule: "below" | "above";
  targetValue?: number | null;
  source: "manual" | "url";
  fetchUrl?: string;
  fetchPath?: string;
  fetchHeaders?: string;
  intervalMin: number;
  note?: string;
}

const EMOJI_CHOICES = ["🖴", "🪙", "💱", "📈", "🏠", "✈️", "🎮", "⛽", "💊", "👁"];
const INTERVAL_OPTIONS = [
  { label: "每 30 分钟", value: 30 },
  { label: "每小时", value: 60 },
  { label: "每 6 小时", value: 360 },
  { label: "每天", value: 1440 },
];

const SIGNAL_STYLE: Record<MonitorSignal, { color: string; bg: string }> = {
  buy: { color: "#059669", bg: "rgba(16,185,129,0.14)" },
  watch: { color: "#d97706", bg: "rgba(245,158,11,0.14)" },
  high: { color: "#6b7280", bg: "rgba(16,24,40,0.06)" },
  none: { color: "#6b7280", bg: "rgba(16,24,40,0.06)" },
  empty: { color: "#6b7280", bg: "rgba(16,24,40,0.06)" },
};

function TrendArrow({ trend }: { trend: "up" | "down" | "flat" | "unknown" }) {
  if (trend === "up") return <span className="text-red-500"><ArrowUpOutlined /> 连涨</span>;
  if (trend === "down") return <span style={{ color: "#10b981" }}><ArrowDownOutlined /> 连跌</span>;
  if (trend === "flat") return <span className="text-neutral-400"><MinusOutlined /> 平稳</span>;
  return null;
}

export function MonitorsPage() {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [editing, setEditing] = useState<MonitorItem | null>(null);
  const [creating, setCreating] = useState(false);
  const [detailId, setDetailId] = useState<number | null>(null);
  const [detailDays, setDetailDays] = useState(90);
  const [form] = Form.useForm<MonitorFormValues>();
  const [quickRecord, setQuickRecord] = useState<Record<number, number | undefined>>({});

  const items = useQuery({ queryKey: ["monitors"], queryFn: () => api.get<MonitorItem[]>("/monitors") });
  const detail = useQuery({
    queryKey: ["monitor-history", detailId, detailDays],
    queryFn: () => api.get<MonitorHistory>(`/monitors/${detailId}/history?days=${detailDays}`),
    enabled: detailId != null,
  });

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ["monitors"] });
    void qc.invalidateQueries({ queryKey: ["monitor-history"] });
    void qc.invalidateQueries({ queryKey: ["overview"] });
  };

  const createItem = useMutation({
    mutationFn: (body: MonitorFormValues) => api.post("/monitors", body),
    onSuccess: () => {
      invalidate();
      setCreating(false);
      void message.success("监控已建立");
    },
    onError: (e: Error) => void message.error(e.message),
  });
  const updateItem = useMutation({
    mutationFn: ({ id, body }: { id: number; body: Partial<MonitorFormValues> & { status?: "active" | "paused" } }) =>
      api.patch(`/monitors/${id}`, body),
    onSuccess: () => {
      invalidate();
      setEditing(null);
      void message.success("已保存");
    },
    onError: (e: Error) => void message.error(e.message),
  });
  const removeItem = useMutation({
    mutationFn: (id: number) => api.del(`/monitors/${id}`),
    onSuccess: () => {
      invalidate();
      void message.success("已删除（含历史数据）");
    },
  });
  const addSample = useMutation({
    mutationFn: ({ id, value }: { id: number; value: number }) => api.post(`/monitors/${id}/samples`, { value }),
    onSuccess: () => {
      invalidate();
      void message.success("已记录");
    },
    onError: (e: Error) => void message.error(e.message),
  });
  const fetchNow = useMutation({
    mutationFn: (id: number) => api.post<{ ok: boolean; value?: number; error?: string }>(`/monitors/${id}/fetch`),
    onSuccess: (res) => {
      invalidate();
      if (res.ok) void message.success(`已采集：${res.value}`);
      else void message.error(`采集失败：${res.error}`);
    },
  });
  const removeSample = useMutation({
    mutationFn: ({ id, sid }: { id: number; sid: number }) => api.del(`/monitors/${id}/samples/${sid}`),
    onSuccess: () => {
      invalidate();
      void message.success("已删除该数据点");
    },
  });

  const source = Form.useWatch("source", form) ?? "manual";

  const openEditor = (item: MonitorItem | null) => {
    if (item) {
      setEditing(item);
      form.setFieldsValue({
        name: item.name,
        emoji: item.emoji,
        unit: item.unit ?? undefined,
        rule: item.rule,
        targetValue: item.targetValue ?? undefined,
        source: item.source,
        fetchUrl: item.fetchUrl ?? undefined,
        fetchPath: item.fetchPath ?? undefined,
        fetchHeaders: item.fetchHeaders ?? undefined,
        intervalMin: item.intervalMin,
        note: item.note ?? undefined,
      });
    } else {
      setCreating(true);
      form.setFieldsValue({
        name: "", emoji: "🖴", unit: undefined, rule: "below", targetValue: undefined,
        source: "manual", fetchUrl: undefined, fetchPath: undefined, fetchHeaders: undefined,
        intervalMin: 60, note: undefined,
      });
    }
  };

  const submitForm = async () => {
    const values = await form.validateFields();
    const body: MonitorFormValues = {
      ...values,
      targetValue: values.targetValue ?? null,
      fetchUrl: values.source === "url" ? values.fetchUrl : undefined,
      fetchPath: values.source === "url" ? values.fetchPath : undefined,
      fetchHeaders: values.source === "url" ? values.fetchHeaders : undefined,
    };
    if (editing) updateItem.mutate({ id: editing.id, body });
    else createItem.mutate(body);
  };

  return (
    <div>
      <PageHeader
        title="监控提醒"
        description="盯住价格与指标，到点就提醒你出手"
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={() => openEditor(null)}>
            新建监控
          </Button>
        }
      />

      {items.isLoading ? (
        <div className="py-16 text-center"><Skeleton active paragraph={{ rows: 6 }} /></div>
      ) : (items.data ?? []).length === 0 ? (
        <div className="card-modern mt-4">
          <Empty className="py-14" image={Empty.PRESENTED_IMAGE_SIMPLE} description="还没有监控项，比如盯一下硬盘价格" />
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
          {(items.data ?? []).map((m) => {
            const style = SIGNAL_STYLE[m.advice.signal];
            return (
              <section
                key={m.id}
                className="card-modern card-hover p-5"
                style={m.status === "paused" ? { opacity: 0.72 } : undefined}
              >
                <header className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-black/[0.04] text-xl dark:bg-white/[0.06]">
                      {m.emoji}
                    </span>
                    <div>
                      <div className="flex items-center gap-2">
                        <Typography.Text strong className="!text-[15px]">{m.name}</Typography.Text>
                        {m.status === "paused" && <Tag>已暂停</Tag>}
                        <Tag>{m.source === "url" ? `自动 · ${m.intervalMin}分钟` : "手动"}</Tag>
                      </div>
                      <div className="mt-0.5 text-xs text-neutral-500">
                        {m.targetValue != null
                          ? (m.rule === "below" ? `目标价 ≤ ${m.targetValue} ${m.unit ?? ""}` : `目标价 ≥ ${m.targetValue} ${m.unit ?? ""}`)
                          : "未设目标价"}
                      </div>
                    </div>
                  </div>
                  <Dropdown
                    menu={{
                      items: [
                        { key: "edit", icon: <EditOutlined />, label: "编辑" },
                        ...(m.source === "url"
                          ? [{ key: "fetch", icon: <CloudDownloadOutlined />, label: "立即采集" }]
                          : []),
                        m.status === "active"
                          ? { key: "pause", label: "暂停" }
                          : { key: "resume", label: "恢复" },
                        { type: "divider" as const },
                        { key: "delete", icon: <DeleteOutlined />, label: "删除", danger: true },
                      ],
                      onClick: ({ key }) => {
                        if (key === "edit") openEditor(m);
                        if (key === "fetch") fetchNow.mutate(m.id);
                        if (key === "pause") updateItem.mutate({ id: m.id, body: { status: "paused" } });
                        if (key === "resume") updateItem.mutate({ id: m.id, body: { status: "active" } });
                        if (key === "delete") removeItem.mutate(m.id);
                      },
                    }}
                  >
                    <Button type="text" size="small" icon={<MoreOutlined />} aria-label="更多操作" />
                  </Dropdown>
                </header>

                {/* 当前值 + 建议徽标 */}
                <div className="mt-3 flex items-end justify-between gap-3">
                  <div className="leading-tight">
                    <span className="tabular-nums text-[26px] font-semibold">
                      {m.currentValue != null ? formatValueOf(m.currentValue) : "—"}
                    </span>
                    {m.unit && <span className="ml-1 text-sm text-neutral-400">{m.unit}</span>}
                    <span className="ml-3 text-xs"><TrendArrow trend={m.advice.trend} /></span>
                  </div>
                  <Tooltip title={m.advice.reason}>
                    <span
                      className="rounded-full px-3 py-1 text-xs font-semibold"
                      style={{ color: style.color, background: style.bg }}
                    >
                      {m.advice.label}
                    </span>
                  </Tooltip>
                </div>

                {/* 迷你走势 */}
                <div className="mt-3">
                  <Sparkline points={m.spark} target={m.targetValue} color="#10b981" />
                </div>

                {/* 底部操作 */}
                <footer className="mt-3 flex items-center justify-between">
                  <Typography.Text type="secondary" className="text-xs">
                    {m.lastRecordAt ? `最近数据：${dayjs(m.lastRecordAt).format("MM-DD HH:mm")}` : "还没有数据点"}
                    {m.lastError && (
                      <Tooltip title={m.lastError}>
                        <Tag color="error" className="!ml-2 !m-0">采集失败</Tag>
                      </Tooltip>
                    )}
                  </Typography.Text>
                  <Space size={4}>
                    <Popover
                      trigger="click"
                      content={
                        <Space.Compact>
                          <InputNumber
                            placeholder={`新价格${m.unit ? `（${m.unit}）` : ""}`}
                            value={quickRecord[m.id]}
                            onChange={(v) => setQuickRecord((s) => ({ ...s, [m.id]: v ?? undefined }))}
                            style={{ width: 150 }}
                          />
                          <Button
                            type="primary"
                            disabled={!quickRecord[m.id]}
                            loading={addSample.isPending && addSample.variables?.id === m.id}
                            onClick={() => {
                              const value = quickRecord[m.id];
                              if (value) addSample.mutate({ id: m.id, value });
                            }}
                          >
                            记录
                          </Button>
                        </Space.Compact>
                      }
                    >
                      <Button size="small" icon={<PlusOutlined />}>记录价格</Button>
                    </Popover>
                    <Button size="small" type="primary" ghost onClick={() => setDetailId(m.id)}>
                      详情
                    </Button>
                  </Space>
                </footer>
              </section>
            );
          })}
        </div>
      )}

      {/* 详情抽屉 */}
      <Drawer
        title={detail?.data ? undefined : "监控详情"}
        open={detailId != null}
        onClose={() => setDetailId(null)}
        width={720}
        destroyOnHidden
      >
        {detail.data ? (
          <MonitorDetail
            item={(items.data ?? []).find((x) => x.id === detailId) as MonitorItem}
            history={detail.data}
            days={detailDays}
            onDaysChange={setDetailDays}
            onDeleteSample={(sid) => detailId != null && removeSample.mutate({ id: detailId, sid })}
            onAddValue={(value) => detailId != null && addSample.mutate({ id: detailId, value })}
          />
        ) : (
          <Skeleton active paragraph={{ rows: 8 }} />
        )}
      </Drawer>

      {/* 新建/编辑弹窗 */}
      <Modal
        title={editing ? "编辑监控" : "新建监控"}
        open={creating || Boolean(editing)}
        onCancel={() => {
          setCreating(false);
          setEditing(null);
        }}
        onOk={() => void submitForm()}
        okText={editing ? "保存" : "创建"}
        cancelText="取消"
        destroyOnHidden
        confirmLoading={createItem.isPending || updateItem.isPending}
      >
        <Form form={form} layout="vertical" className="!pt-2">
          <div className="grid grid-cols-[1fr_88px] gap-x-3">
            <Form.Item name="name" label="监控什么" rules={[{ required: true, message: "名称不能为空" }]}>
              <Input placeholder="比如：机械硬盘价格（4TB）" maxLength={60} />
            </Form.Item>
            <Form.Item name="emoji" label="图标">
              <Select>
                {EMOJI_CHOICES.map((e) => (
                  <Select.Option key={e} value={e}><span className="text-lg">{e}</span></Select.Option>
                ))}
              </Select>
            </Form.Item>
          </div>
          <div className="grid grid-cols-3 gap-x-3">
            <Form.Item name="rule" label="买入规则" initialValue="below">
              <Select
                options={[
                  { value: "below", label: "低于目标价买入" },
                  { value: "above", label: "高于目标价买入" },
                ]}
              />
            </Form.Item>
            <Form.Item name="targetValue" label="目标价">
              <InputNumber min={0.0001} style={{ width: "100%" }} placeholder="可选" />
            </Form.Item>
            <Form.Item name="unit" label="单位">
              <Input placeholder="元 / 元/克 / CNY" maxLength={16} />
            </Form.Item>
          </div>
          <Form.Item name="source" label="数据来源" initialValue="manual">
            <Segmented
              block
              options={[
                { label: "手动记录", value: "manual" },
                { label: "定时抓取 JSON", value: "url" },
              ]}
            />
          </Form.Item>
          {source === "url" && (
            <>
              <Form.Item
                name="fetchUrl"
                label="抓取地址"
                rules={[{ required: true, message: "填一个返回 JSON 的 http(s) 地址" }]}
              >
                <Input placeholder="https://api.example.com/latest" />
              </Form.Item>
              <div className="grid grid-cols-2 gap-x-3">
                <Form.Item name="fetchPath" label="取值路径" initialValue="rates.CNY">
                  <Input placeholder="比如 data.price" />
                </Form.Item>
                <Form.Item name="intervalMin" label="采集间隔" initialValue={60}>
                  <Select options={INTERVAL_OPTIONS} />
                </Form.Item>
              </div>
              <Form.Item name="fetchHeaders" label="请求头（可选）">
                <Input.TextArea rows={2} placeholder={"Authorization: Bearer xxx\nAccept: application/json"} />
              </Form.Item>
            </>
          )}
          <Form.Item name="note" label="备注">
            <Input.TextArea rows={2} placeholder="出手条件、比价渠道…（可选）" maxLength={500} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}

/** 详情抽屉内容：大图 + 统计 + 数据点管理 */
function MonitorDetail({
  item,
  history,
  days,
  onDaysChange,
  onDeleteSample,
  onAddValue,
}: {
  item: MonitorItem;
  history: MonitorHistory;
  days: number;
  onDaysChange: (d: number) => void;
  onDeleteSample: (sid: number) => void;
  onAddValue: (value: number) => void;
}) {
  const style = SIGNAL_STYLE[history.advice.signal];
  const [newValue, setNewValue] = useState<number | undefined>();

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="text-2xl">{item.emoji}</span>
          <Typography.Title level={4} style={{ marginBottom: 0 }}>{item.name}</Typography.Title>
        </div>
        <Segmented
          value={days}
          onChange={(v) => onDaysChange(v as number)}
          options={[
            { label: "7 天", value: 7 },
            { label: "30 天", value: 30 },
            { label: "90 天", value: 90 },
            { label: "1 年", value: 365 },
          ]}
        />
      </div>

      <div
        className="rounded-xl px-4 py-3 text-[13px]"
        style={{ background: style.bg, color: style.color }}
      >
        <span className="font-semibold">{history.advice.label}</span>
        <span className="ml-2 opacity-80">{history.advice.reason}</span>
      </div>

      <div className="card-modern p-4">
        <LineChart points={history.samples.map((s) => ({ value: s.value, takenAt: s.takenAt }))} target={item.targetValue} />
      </div>

      <div className="grid grid-cols-4 gap-3">
        <div className="card-modern p-3 text-center">
          <Statistic title="当前" value={history.stats.current ?? "—"} precision={2} />
        </div>
        <div className="card-modern p-3 text-center">
          <Statistic title="最低" value={history.stats.min ?? "—"} precision={2} />
        </div>
        <div className="card-modern p-3 text-center">
          <Statistic title="最高" value={history.stats.max ?? "—"} precision={2} />
        </div>
        <div className="card-modern p-3 text-center">
          <Statistic title="均值" value={history.stats.avg ?? "—"} precision={2} />
        </div>
      </div>

      {/* 补录 */}
      <div className="flex items-center gap-2">
        <InputNumber
          placeholder="补录一个数据点"
          value={newValue}
          onChange={(v) => setNewValue(v ?? undefined)}
          style={{ width: 180 }}
        />
        <Button
          type="primary"
          disabled={!newValue}
          onClick={() => {
            if (newValue) {
              onAddValue(newValue);
              setNewValue(undefined);
            }
          }}
        >
          补录
        </Button>
        <Typography.Text type="secondary" className="ml-auto text-xs">
          共 {history.stats.count} 个数据点
        </Typography.Text>
      </div>

      <ul className="flex max-h-72 flex-col divide-y divide-black/5 overflow-auto rounded-xl dark:divide-white/5">
        {history.samples.slice().reverse().slice(0, 40).map((s) => (
          <li key={s.id} className="group flex items-center gap-3 px-3 py-2 text-[13px]">
            <Tag className="!m-0">{s.source === "auto" ? "自动" : "手动"}</Tag>
            <span className="tabular-nums font-medium">{formatValueOf(s.value)} {item.unit ?? ""}</span>
            {s.memo && <span className="text-xs text-neutral-500">{s.memo}</span>}
            <span className="ml-auto text-xs text-neutral-400">{dayjs(s.takenAt).format("MM-DD HH:mm")}</span>
            <Popconfirm title="删除该数据点？" okText="删除" cancelText="取消" okButtonProps={{ danger: true }} onConfirm={() => onDeleteSample(s.id)}>
              <Button type="text" size="small" danger icon={<DeleteOutlined />} className="opacity-0 transition group-hover:opacity-100" aria-label="删除数据点" />
            </Popconfirm>
          </li>
        ))}
      </ul>
    </div>
  );
}
