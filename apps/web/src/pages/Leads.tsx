import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  App,
  Button,
  Empty,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Segmented,
  Select,
  Skeleton,
  Table,
  Tag,
  Typography,
} from "antd";
import { DeleteOutlined, EditOutlined, PhoneOutlined, PlusOutlined } from "@ant-design/icons";
import { api } from "../lib/api";
import type { Lead, LeadStatus, Project } from "../lib/types";
import { PageHeader } from "../components/PageHeader";

const STATUS_META: Record<LeadStatus, { label: string; color: string }> = {
  open: { label: "跟进中", color: "blue" },
  won: { label: "已成交", color: "green" },
  lost: { label: "已关闭", color: "default" },
};

interface LeadFormValues {
  name: string;
  source?: string;
  projectId?: number;
  lastTouchDay?: string;
  nextAction?: string;
  amount?: number;
  status: LeadStatus;
  note?: string;
}

export function LeadsPage() {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [filter, setFilter] = useState<"all" | LeadStatus>("all");
  const [editing, setEditing] = useState<Lead | null>(null);
  const [creating, setCreating] = useState(false);
  const [form] = Form.useForm<LeadFormValues>();

  const leads = useQuery({ queryKey: ["leads"], queryFn: () => api.get<Lead[]>("/leads") });
  const projects = useQuery({ queryKey: ["projects"], queryFn: () => api.get<Project[]>("/projects") });

  const invalidate = () => void qc.invalidateQueries({ queryKey: ["leads"] });

  const create = useMutation({
    mutationFn: (body: LeadFormValues) => api.post("/leads", body),
    onSuccess: () => {
      invalidate();
      setCreating(false);
      void message.success("线索已记录");
    },
    onError: (e: Error) => void message.error(e.message),
  });
  const update = useMutation({
    mutationFn: ({ id, body }: { id: number; body: Partial<LeadFormValues> }) => api.patch(`/leads/${id}`, body),
    onSuccess: () => {
      invalidate();
      setEditing(null);
      void message.success("已保存");
    },
    onError: (e: Error) => void message.error(e.message),
  });
  const touch = useMutation({
    mutationFn: (id: number) => api.post<{ day: string }>(`/leads/${id}/touch`),
    onSuccess: (r) => {
      invalidate();
      void message.success(`已记一次跟进（${r.day}）`);
    },
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.del(`/leads/${id}`),
    onSuccess: () => {
      invalidate();
      void message.success("已删除");
    },
  });

  const openEditor = (l: Lead | null) => {
    if (l) {
      setEditing(l);
      form.setFieldsValue({
        name: l.name,
        source: l.source ?? undefined,
        projectId: l.projectId ?? undefined,
        lastTouchDay: l.lastTouchDay ?? undefined,
        nextAction: l.nextAction ?? undefined,
        amount: l.amountYuan ?? undefined,
        status: l.status,
        note: l.note ?? undefined,
      });
    } else {
      setCreating(true);
      form.setFieldsValue({
        name: "", source: undefined, projectId: undefined, lastTouchDay: undefined,
        nextAction: undefined, amount: undefined, status: "open", note: undefined,
      });
    }
  };

  const submit = async () => {
    const values = await form.validateFields();
    if (editing) update.mutate({ id: editing.id, body: values });
    else create.mutate(values);
  };

  const rows = (leads.data ?? []).filter((l) => filter === "all" || l.status === filter);

  return (
    <div>
      <PageHeader
        title="线索跟进"
        description="谁、跟哪个项目有关、下次做什么、涉及多少钱"
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={() => openEditor(null)}>
            新增线索
          </Button>
        }
      />

      <div className="mt-3">
        <Segmented
          value={filter}
          onChange={(v) => setFilter(v as "all" | LeadStatus)}
          options={[
            { label: "全部", value: "all" },
            { label: "跟进中", value: "open" },
            { label: "已成交", value: "won" },
            { label: "已关闭", value: "lost" },
          ]}
        />
      </div>

      <div className="card-modern mt-4 p-2">
        {leads.isLoading ? (
          <div className="p-4"><Skeleton active paragraph={{ rows: 6 }} /></div>
        ) : rows.length === 0 ? (
          <Empty className="py-14" image={Empty.PRESENTED_IMAGE_SIMPLE} description="还没有线索" />
        ) : (
          <Table<Lead>
            rowKey="id"
            dataSource={rows}
            pagination={false}
            size="middle"
            columns={[
              {
                title: "谁",
                dataIndex: "name",
                render: (v: string, r) => (
                  <div>
                    <div className="text-[13px] font-medium">{v}</div>
                    {r.source && <div className="text-[11px] text-neutral-400">{r.source}</div>}
                  </div>
                ),
              },
              {
                title: "关联项目",
                dataIndex: "projectName",
                width: 150,
                render: (v: string | null) => v ?? <Typography.Text type="secondary">—</Typography.Text>,
              },
              {
                title: "最近跟进",
                dataIndex: "lastTouchDay",
                width: 120,
                render: (v: string | null) => v ?? <Typography.Text type="secondary">未跟进</Typography.Text>,
              },
              {
                title: "下次动作",
                dataIndex: "nextAction",
                ellipsis: true,
                render: (v: string | null) => v ?? <Typography.Text type="secondary">—</Typography.Text>,
              },
              {
                title: "金额",
                dataIndex: "amountYuan",
                width: 110,
                align: "right",
                render: (v: number | null) =>
                  v != null ? <span className="tabular-nums">¥{v.toFixed(2)}</span> : <Typography.Text type="secondary">—</Typography.Text>,
              },
              {
                title: "状态",
                dataIndex: "status",
                width: 90,
                render: (v: LeadStatus) => <Tag color={STATUS_META[v].color} className="!m-0">{STATUS_META[v].label}</Tag>,
              },
              {
                title: "",
                width: 150,
                render: (_v, r) => (
                  <div className="flex items-center gap-1">
                    <Button size="small" type="text" icon={<PhoneOutlined />} onClick={() => touch.mutate(r.id)}>
                      跟进
                    </Button>
                    <Button size="small" type="text" icon={<EditOutlined />} onClick={() => openEditor(r)} aria-label="编辑" />
                    <Popconfirm title="删除这条线索？" okText="删除" cancelText="取消" okButtonProps={{ danger: true }} onConfirm={() => remove.mutate(r.id)}>
                      <Button size="small" type="text" danger icon={<DeleteOutlined />} aria-label="删除" />
                    </Popconfirm>
                  </div>
                ),
              },
            ]}
          />
        )}
      </div>

      <Modal
        title={editing ? "编辑线索" : "新增线索"}
        open={creating || Boolean(editing)}
        onCancel={() => {
          setCreating(false);
          setEditing(null);
        }}
        onOk={() => void submit()}
        okText={editing ? "保存" : "创建"}
        cancelText="取消"
        destroyOnHidden
        confirmLoading={create.isPending || update.isPending}
      >
        <Form form={form} layout="vertical" className="!pt-2">
          <div className="grid grid-cols-2 gap-x-3">
            <Form.Item name="name" label="对方是谁" rules={[{ required: true, message: "不能为空" }]}>
              <Input placeholder="客户 / 联系人 / 渠道名" maxLength={120} />
            </Form.Item>
            <Form.Item name="source" label="来自哪里">
              <Input placeholder="朋友介绍 / 官网表单 / 社群" maxLength={120} />
            </Form.Item>
          </div>
          <div className="grid grid-cols-2 gap-x-3">
            <Form.Item name="projectId" label="关联项目（可选）">
              <Select
                allowClear
                placeholder="选择项目"
                options={(projects.data ?? []).map((p) => ({ value: p.id, label: p.name }))}
              />
            </Form.Item>
            <Form.Item name="amount" label="涉及金额（元，可选）">
              <InputNumber min={0.01} max={10000000} style={{ width: "100%" }} placeholder="0.00" />
            </Form.Item>
          </div>
          <div className="grid grid-cols-2 gap-x-3">
            <Form.Item name="lastTouchDay" label="最近跟进日">
              <Input placeholder="YYYY-MM-DD" maxLength={10} />
            </Form.Item>
            <Form.Item name="status" label="状态">
              <Select
                options={[
                  { value: "open", label: "跟进中" },
                  { value: "won", label: "已成交" },
                  { value: "lost", label: "已关闭" },
                ]}
              />
            </Form.Item>
          </div>
          <Form.Item name="nextAction" label="下次动作">
            <Input placeholder="比如：周三前发报价单" maxLength={200} />
          </Form.Item>
          <Form.Item name="note" label="备注">
            <Input.TextArea rows={2} maxLength={500} placeholder="需求要点、顾虑…（可选）" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
