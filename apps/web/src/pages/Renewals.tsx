import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  App,
  Button,
  Empty,
  Form,
  Input,
  InputNumber,
  List,
  Modal,
  Popconfirm,
  Select,
  Skeleton,
  Tag,
  Typography,
} from "antd";
import { CheckOutlined, DeleteOutlined, EditOutlined, PlusOutlined } from "@ant-design/icons";
import { api } from "../lib/api";
import type { Renewal, RenewalCategory } from "../lib/types";
import { PageHeader } from "../components/PageHeader";

const CATEGORY_OPTIONS: Array<{ value: RenewalCategory; label: string }> = [
  { value: "domain", label: "域名" },
  { value: "cert", label: "证书" },
  { value: "subscription", label: "订阅" },
  { value: "contract", label: "合同" },
  { value: "account", label: "开发者账号" },
  { value: "other", label: "其他" },
];

interface RenewalFormValues {
  name: string;
  category: RenewalCategory;
  dueDay: string;
  remindDaysBefore: number;
  cycleDays?: number;
  note?: string;
}

function urgencyOf(r: Renewal): { color: string; text: string } {
  if (r.overdue) return { color: "error", text: `逾期 ${Math.abs(r.daysLeft)} 天` };
  if (r.expiring) return { color: "warning", text: `剩 ${r.daysLeft} 天` };
  return { color: "default", text: `剩 ${r.daysLeft} 天` };
}

export function RenewalsPage() {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [editing, setEditing] = useState<Renewal | null>(null);
  const [creating, setCreating] = useState(false);
  const [form] = Form.useForm<RenewalFormValues>();

  const renewals = useQuery({ queryKey: ["renewals"], queryFn: () => api.get<Renewal[]>("/renewals") });
  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ["renewals"] });
    void qc.invalidateQueries({ queryKey: ["overview"] });
  };

  const create = useMutation({
    mutationFn: (body: RenewalFormValues) => api.post("/renewals", body),
    onSuccess: () => {
      invalidate();
      setCreating(false);
      void message.success("已加入到期提醒");
    },
    onError: (e: Error) => void message.error(e.message),
  });
  const update = useMutation({
    mutationFn: ({ id, body }: { id: number; body: Partial<RenewalFormValues> }) => api.patch(`/renewals/${id}`, body),
    onSuccess: () => {
      invalidate();
      setEditing(null);
      void message.success("已保存");
    },
    onError: (e: Error) => void message.error(e.message),
  });
  const renewed = useMutation({
    mutationFn: (id: number) => api.post<{ ok: boolean; rolled: boolean; dueDay?: string }>(`/renewals/${id}/renewed`),
    onSuccess: (r) => {
      invalidate();
      void message.success(r.rolled ? `已顺延到 ${r.dueDay}` : "已完成，一次性项已归档删除");
    },
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.del(`/renewals/${id}`),
    onSuccess: () => {
      invalidate();
      void message.success("已删除");
    },
  });

  const openEditor = (r: Renewal | null) => {
    if (r) {
      setEditing(r);
      form.setFieldsValue({
        name: r.name,
        category: r.category,
        dueDay: r.dueDay,
        remindDaysBefore: r.remindDaysBefore,
        cycleDays: r.cycleDays ?? undefined,
        note: r.note ?? undefined,
      });
    } else {
      setCreating(true);
      form.setFieldsValue({ name: "", category: "subscription", dueDay: "", remindDaysBefore: 30, cycleDays: undefined, note: undefined });
    }
  };

  const submit = async () => {
    const values = await form.validateFields();
    if (editing) update.mutate({ id: editing.id, body: values });
    else create.mutate(values);
  };

  const rows = renewals.data ?? [];
  const expiringCount = rows.filter((r) => r.expiring || r.overdue).length;

  return (
    <div>
      <PageHeader
        title="到期提醒"
        description="域名、证书、订阅、合同的续费日都收在这里"
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={() => openEditor(null)}>
            新增到期项
          </Button>
        }
      />

      {expiringCount > 0 && (
        <div className="mt-3 rounded-xl bg-amber-500/10 px-4 py-2.5 text-[13px] text-amber-700 dark:text-amber-400">
          有 <b>{expiringCount}</b> 项已到期或进入提醒窗口，记得处理续费。
        </div>
      )}

      <div className="card-modern mt-4 p-2">
        {renewals.isLoading ? (
          <div className="p-4"><Skeleton active paragraph={{ rows: 6 }} /></div>
        ) : rows.length === 0 ? (
          <Empty className="py-14" image={Empty.PRESENTED_IMAGE_SIMPLE} description="还没有到期项，把域名和订阅加进来吧" />
        ) : (
          <List
            dataSource={rows}
            renderItem={(r) => {
              const u = urgencyOf(r);
              return (
                <List.Item
                  className="!px-3"
                  actions={[
                    <Button key="renewed" size="small" icon={<CheckOutlined />} onClick={() => renewed.mutate(r.id)}>
                      {r.cycleDays ? "已续费，顺延" : "已处理"}
                    </Button>,
                    <Button key="edit" size="small" type="text" icon={<EditOutlined />} onClick={() => openEditor(r)} aria-label="编辑" />,
                    <Popconfirm key="del" title="删除这条提醒？" okText="删除" cancelText="取消" okButtonProps={{ danger: true }} onConfirm={() => remove.mutate(r.id)}>
                      <Button size="small" type="text" danger icon={<DeleteOutlined />} aria-label="删除" />
                    </Popconfirm>,
                  ]}
                >
                  <List.Item.Meta
                    title={
                      <span className="flex items-center gap-2">
                        <span className="text-[14px] font-medium">{r.name}</span>
                        <Tag className="!m-0">{r.category_label}</Tag>
                        <Tag color={u.color} className="!m-0">{u.text}</Tag>
                        {r.cycleDays && <Tag className="!m-0">每 {r.cycleDays} 天</Tag>}
                      </span>
                    }
                    description={
                      <Typography.Text type="secondary" className="text-xs">
                        {r.dueDay}
                        {r.cycleDays ? ` · 续费后自动顺延` : " · 一次性"}
                        {` · 提前 ${r.remindDaysBefore} 天提醒`}
                        {r.note ? ` · ${r.note}` : ""}
                      </Typography.Text>
                    }
                  />
                </List.Item>
              );
            }}
          />
        )}
      </div>

      <Modal
        title={editing ? "编辑到期项" : "新增到期项"}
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
          <div className="grid grid-cols-[1fr_140px] gap-x-3">
            <Form.Item name="name" label="名称" rules={[{ required: true, message: "名称不能为空" }]}>
              <Input placeholder="比如：lifeos.dev 域名" maxLength={120} />
            </Form.Item>
            <Form.Item name="category" label="类型">
              <Select options={CATEGORY_OPTIONS} />
            </Form.Item>
          </div>
          <div className="grid grid-cols-3 gap-x-3">
            <Form.Item name="dueDay" label="到期日" rules={[{ required: true, message: "填 YYYY-MM-DD" }]}>
              <Input placeholder="2027-03-01" maxLength={10} />
            </Form.Item>
            <Form.Item name="remindDaysBefore" label="提前几天提醒" initialValue={30}>
              <InputNumber min={1} max={365} style={{ width: "100%" }} />
            </Form.Item>
            <Form.Item name="cycleDays" label="周期天数（可选）" tooltip="填了就是周期项：续费后自动顺延">
              <InputNumber min={1} max={3650} style={{ width: "100%" }} placeholder="365" />
            </Form.Item>
          </div>
          <Form.Item name="note" label="备注">
            <Input placeholder="续费渠道、金额…（可选）" maxLength={500} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
