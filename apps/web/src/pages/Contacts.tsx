import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  App,
  Button,
  DatePicker,
  Drawer,
  Empty,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Segmented,
  Select,
  Skeleton,
  Tag,
  Typography,
} from "antd";
import {
  DeleteOutlined,
  EditOutlined,
  GiftOutlined,
  PhoneOutlined,
  PlusOutlined,
  PushpinFilled,
  PushpinOutlined,
  UserAddOutlined,
} from "@ant-design/icons";
import { CONTACT_RELATIONS, INTERACTION_KINDS, INTERACTION_KIND_EMOJI } from "@lifeos/shared";
import dayjs from "dayjs";
import { api } from "../lib/api";
import { todayStr } from "../lib/format";
import type { Contact, ContactDetail, ContactInteraction, ContactReminders } from "../lib/types";
import { PageHeader } from "../components/PageHeader";

interface ContactFormValues {
  name: string;
  relation: string;
  phone?: string;
  email?: string;
  wechat?: string;
  birthday?: dayjs.Dayjs | null;
  contactFreqDays?: number | null;
  note?: string;
  pinned?: boolean;
}

interface InteractionFormValues {
  day: dayjs.Dayjs;
  kind: string;
  summary?: string;
}

const RELATION_COLOR: Record<string, string> = {
  家人: "red",
  朋友: "green",
  同事: "blue",
  客户: "purple",
  其他: "default",
};

/** 生日只显示月日（1900 年视为不关心出生年） */
function birthdayLabel(birthday: string): string {
  const [y, m, d] = birthday.split("-");
  return y === "1900" ? `${Number(m)}月${Number(d)}日` : `${y}-${m}-${d}`;
}

export function ContactsPage() {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [filter, setFilter] = useState<string>("all");
  const [editing, setEditing] = useState<Contact | null>(null);
  const [creating, setCreating] = useState(false);
  const [detailId, setDetailId] = useState<number | null>(null);
  const [form] = Form.useForm<ContactFormValues>();
  const [interactionForm] = Form.useForm<InteractionFormValues>();
  const today = todayStr();

  const contacts = useQuery({
    queryKey: ["contacts", filter],
    queryFn: () => api.get<Contact[]>(`/contacts${filter !== "all" ? `?relation=${encodeURIComponent(filter)}` : ""}`),
  });
  const reminders = useQuery({ queryKey: ["contact-reminders"], queryFn: () => api.get<ContactReminders>("/contacts/reminders") });
  const detail = useQuery({
    queryKey: ["contact-detail", detailId],
    queryFn: () => api.get<ContactDetail>(`/contacts/${detailId}`),
    enabled: detailId != null,
  });

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ["contacts"] });
    void qc.invalidateQueries({ queryKey: ["contact-reminders"] });
    void qc.invalidateQueries({ queryKey: ["contact-detail"] });
    void qc.invalidateQueries({ queryKey: ["search"] });
  };

  const create = useMutation({
    mutationFn: (body: Record<string, unknown>) => api.post("/contacts", body),
    onSuccess: () => {
      invalidate();
      setCreating(false);
      void message.success("联系人已添加");
    },
    onError: (e: Error) => void message.error(e.message),
  });
  const update = useMutation({
    mutationFn: ({ id, body }: { id: number; body: Record<string, unknown> }) => api.patch(`/contacts/${id}`, body),
    onSuccess: () => {
      invalidate();
      setEditing(null);
      void message.success("已保存");
    },
    onError: (e: Error) => void message.error(e.message),
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.del(`/contacts/${id}`),
    onSuccess: () => {
      invalidate();
      setDetailId(null);
      void message.success("已删除（互动记录一并删除）");
    },
  });
  const pin = useMutation({
    mutationFn: (c: Contact) => api.patch(`/contacts/${c.id}`, { pinned: !c.pinned }),
    onSuccess: invalidate,
  });
  const addInteraction = useMutation({
    mutationFn: ({ id, body }: { id: number; body: Record<string, unknown> }) => api.post(`/contacts/${id}/interactions`, body),
    onSuccess: () => {
      invalidate();
      interactionForm.resetFields();
      void message.success("已记一次互动");
    },
    onError: (e: Error) => void message.error(e.message),
  });
  const removeInteraction = useMutation({
    mutationFn: ({ id, iid }: { id: number; iid: number }) => api.del(`/contacts/${id}/interactions/${iid}`),
    onSuccess: invalidate,
  });

  const openEditor = (c: Contact | null) => {
    if (c) {
      setEditing(c);
      form.setFieldsValue({
        name: c.name,
        relation: c.relation,
        phone: c.phone ?? undefined,
        email: c.email ?? undefined,
        wechat: c.wechat ?? undefined,
        birthday: c.birthday ? dayjs(c.birthday) : null,
        contactFreqDays: c.contactFreqDays,
        note: c.note ?? undefined,
        pinned: c.pinned,
      });
    } else {
      setEditing(null);
      setCreating(true);
      form.setFieldsValue({
        name: "",
        relation: "朋友",
        phone: undefined,
        email: undefined,
        wechat: undefined,
        birthday: null,
        contactFreqDays: null,
        note: undefined,
        pinned: false,
      });
    }
  };

  const submit = async () => {
    const v = await form.validateFields();
    const body = {
      name: v.name,
      relation: v.relation,
      phone: v.phone || null,
      email: v.email || null,
      wechat: v.wechat || null,
      birthday: v.birthday ? (v.birthday as dayjs.Dayjs).format("YYYY-MM-DD") : null,
      contactFreqDays: v.contactFreqDays ?? null,
      note: v.note || null,
      pinned: v.pinned ?? false,
    };
    if (editing) update.mutate({ id: editing.id, body });
    else create.mutate(body);
  };

  const submitInteraction = async () => {
    if (detailId == null) return;
    const v = await interactionForm.validateFields();
    addInteraction.mutate({
      id: detailId,
      body: {
        day: (v.day as dayjs.Dayjs).format("YYYY-MM-DD"),
        kind: v.kind,
        summary: v.summary || null,
      },
    });
  };

  const rows = contacts.data ?? [];
  const rem = reminders.data;

  return (
    <div>
      <PageHeader
        title="联系人"
        description="重要的人，值得被记得 —— 生日、联系频率、每次聊了什么"
        extra={
          <Button type="primary" icon={<UserAddOutlined />} onClick={() => openEditor(null)}>
            添加联系人
          </Button>
        }
      />

      {/* 提醒区：近期生日 + 逾期未联系 */}
      {rem && (rem.birthdays.length > 0 || rem.overdue.length > 0) && (
        <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
          <section className="card-modern p-5">
            <header className="mb-3 flex items-center gap-2">
              <GiftOutlined className="text-rose-500" />
              <Typography.Text strong className="text-[15px]">近期生日</Typography.Text>
              <Tag className="!m-0">{rem.birthdays.length}</Tag>
            </header>
            {rem.birthdays.length === 0 ? (
              <Typography.Text type="secondary" className="text-[13px]">未来 14 天没有生日</Typography.Text>
            ) : (
              <ul className="flex flex-col gap-2">
                {rem.birthdays.map((b) => (
                  <li key={b.id} className="flex items-center gap-2.5 text-[13px]">
                    <button type="button" className="min-w-0 flex-1 truncate text-left hover:underline" onClick={() => setDetailId(b.id)}>
                      {b.name}
                    </button>
                    <span className="shrink-0 text-xs text-neutral-400">{birthdayLabel(b.birthday)}</span>
                    <Tag className="!m-0" color={b.daysLeft <= 3 ? "red" : "orange"}>
                      {b.daysLeft === 0 ? "今天" : `${b.daysLeft} 天后`}
                    </Tag>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card-modern p-5">
            <header className="mb-3 flex items-center gap-2">
              <PhoneOutlined className="text-amber-500" />
              <Typography.Text strong className="text-[15px]">该主动联系了</Typography.Text>
              <Tag className="!m-0">{rem.overdue.length}</Tag>
            </header>
            {rem.overdue.length === 0 ? (
              <Typography.Text type="secondary" className="text-[13px]">联系节奏都还正常</Typography.Text>
            ) : (
              <ul className="flex flex-col gap-2">
                {rem.overdue.slice(0, 6).map((o) => (
                  <li key={o.id} className="flex items-center gap-2.5 text-[13px]">
                    <button type="button" className="min-w-0 flex-1 truncate text-left hover:underline" onClick={() => setDetailId(o.id)}>
                      {o.name}
                    </button>
                    <Tag className="!m-0" color="default">{o.relation}</Tag>
                    <span className="shrink-0 text-xs text-neutral-500">
                      {o.daysSinceContact == null ? "从未联系" : `${o.daysSinceContact} 天没联系`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {/* 关系筛选 */}
      <div className="mt-4">
        <Segmented
          value={filter}
          onChange={(v) => setFilter(v as string)}
          options={[{ label: "全部", value: "all" }, ...CONTACT_RELATIONS.map((r) => ({ label: r, value: r }))]}
        />
      </div>

      {contacts.isLoading ? (
        <div className="py-16 text-center"><Skeleton active paragraph={{ rows: 6 }} /></div>
      ) : rows.length === 0 ? (
        <div className="card-modern mt-4">
          <Empty className="py-14" image={Empty.PRESENTED_IMAGE_SIMPLE} description="还没有联系人，先把重要的人记进来" />
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
          {rows.map((c) => (
            <section key={c.id} className="card-modern card-hover p-5">
              <header className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Typography.Text strong className="!text-[15px]">{c.name}</Typography.Text>
                    <Tag color={RELATION_COLOR[c.relation] ?? "default"} className="!m-0">{c.relation}</Tag>
                    {c.daysToBirthday != null && c.daysToBirthday <= 14 && (
                      <Tag color="rose" className="!m-0">
                        {c.daysToBirthday === 0 ? "今天生日" : `${c.daysToBirthday} 天后生日`}
                      </Tag>
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-neutral-500">
                    {c.phone && <span>{c.phone}</span>}
                    {c.wechat && <span>微信 {c.wechat}</span>}
                    {c.email && <span className="truncate">{c.email}</span>}
                    {!c.phone && !c.wechat && !c.email && <span>还没填联系方式</span>}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    type="text"
                    size="small"
                    icon={c.pinned ? <PushpinFilled className="text-amber-500" /> : <PushpinOutlined />}
                    onClick={() => pin.mutate(c)}
                    aria-label="置顶"
                  />
                  <Button type="text" size="small" icon={<EditOutlined />} onClick={() => openEditor(c)} aria-label="编辑" />
                  <Popconfirm
                    title="删除这个联系人？"
                    description="所有互动记录会一并删除。"
                    okText="删除"
                    cancelText="取消"
                    okButtonProps={{ danger: true }}
                    onConfirm={() => remove.mutate(c.id)}
                  >
                    <Button type="text" size="small" danger icon={<DeleteOutlined />} aria-label="删除" />
                  </Popconfirm>
                </div>
              </header>

              <div className="mt-3 flex items-center gap-5 text-[13px]">
                <span className="text-neutral-500">
                  最近联系{" "}
                  <b className="tabular-nums text-neutral-800 dark:text-neutral-100">
                    {c.lastContactDay ? `${c.daysSinceContact} 天前` : "—"}
                  </b>
                </span>
                <span className="text-neutral-500">
                  互动 <b className="tabular-nums text-neutral-800 dark:text-neutral-100">{c.interactionCount}</b> 次
                </span>
                {c.contactFreqDays != null && (
                  <span className="text-neutral-500">期望每 {c.contactFreqDays} 天</span>
                )}
                {c.overdueContact && <Tag color="orange" className="!m-0">该联系了</Tag>}
                <Button type="link" size="small" className="ml-auto !px-0" onClick={() => setDetailId(c.id)}>
                  互动记录
                </Button>
              </div>

              {c.note && <p className="mt-2 line-clamp-2 text-xs text-neutral-500">{c.note}</p>}
            </section>
          ))}
        </div>
      )}

      {/* 新建 / 编辑弹窗 */}
      <Modal
        title={editing ? "编辑联系人" : "添加联系人"}
        open={creating || Boolean(editing)}
        onCancel={() => {
          setCreating(false);
          setEditing(null);
        }}
        onOk={() => void submit()}
        okText={editing ? "保存" : "添加"}
        cancelText="取消"
        destroyOnHidden
        confirmLoading={create.isPending || update.isPending}
      >
        <Form form={form} layout="vertical" className="!pt-2">
          <div className="grid grid-cols-[1fr_120px] gap-x-3">
            <Form.Item name="name" label="姓名 / 称呼" rules={[{ required: true, message: "姓名不能为空" }]}>
              <Input placeholder="怎么称呼对方" maxLength={60} />
            </Form.Item>
            <Form.Item name="relation" label="关系">
              <Select options={CONTACT_RELATIONS.map((r) => ({ value: r, label: r }))} />
            </Form.Item>
          </div>
          <div className="grid grid-cols-3 gap-x-3">
            <Form.Item name="phone" label="电话">
              <Input placeholder="可选" maxLength={40} />
            </Form.Item>
            <Form.Item name="wechat" label="微信">
              <Input placeholder="可选" maxLength={60} />
            </Form.Item>
            <Form.Item name="email" label="邮箱">
              <Input placeholder="可选" maxLength={120} />
            </Form.Item>
          </div>
          <div className="grid grid-cols-2 gap-x-3">
            <Form.Item name="birthday" label="生日（提醒用）">
              <DatePicker style={{ width: "100%" }} placeholder="可选" />
            </Form.Item>
            <Form.Item name="contactFreqDays" label="期望联系频率（天）">
              <InputNumber min={1} max={3650} style={{ width: "100%" }} placeholder="如 30 = 每月联系一次" />
            </Form.Item>
          </div>
          <Form.Item name="note" label="备注">
            <Input.TextArea rows={3} maxLength={1000} placeholder="TA 的喜好、忌口、家里几口人…（可选）" />
          </Form.Item>
        </Form>
      </Modal>

      {/* 详情抽屉：档案 + 互动记录 */}
      <Drawer
        title={detail.data?.contact.name ?? "联系人"}
        placement="right"
        width={520}
        open={detailId != null}
        onClose={() => setDetailId(null)}
      >
        {detail.isLoading || !detail.data ? (
          <Skeleton active paragraph={{ rows: 8 }} />
        ) : (
          <div className="flex flex-col gap-6">
            {/* 档案摘要 */}
            <section>
              <div className="flex flex-wrap items-center gap-2">
                <Tag color={RELATION_COLOR[detail.data.contact.relation] ?? "default"} className="!m-0">
                  {detail.data.contact.relation}
                </Tag>
                {detail.data.contact.birthday && (
                  <Tag className="!m-0">生日 {birthdayLabel(detail.data.contact.birthday)}</Tag>
                )}
                {detail.data.contact.contactFreqDays != null && (
                  <Tag className="!m-0">期望每 {detail.data.contact.contactFreqDays} 天联系</Tag>
                )}
              </div>
              <div className="mt-2 flex flex-col gap-1 text-[13px] text-neutral-500">
                {detail.data.contact.phone && <div>电话：{detail.data.contact.phone}</div>}
                {detail.data.contact.wechat && <div>微信：{detail.data.contact.wechat}</div>}
                {detail.data.contact.email && <div>邮箱：{detail.data.contact.email}</div>}
                <div>
                  最近联系：
                  {detail.data.contact.lastContactDay
                    ? `${detail.data.contact.lastContactDay}（${detail.data.contact.daysSinceContact} 天前）`
                    : "还没有记录"}
                </div>
              </div>
              {detail.data.contact.note && (
                <p className="mt-2 whitespace-pre-wrap text-[13px] text-neutral-600 dark:text-neutral-300">
                  {detail.data.contact.note}
                </p>
              )}
            </section>

            {/* 记一次互动 */}
            <section className="card-modern p-4">
              <Typography.Text strong className="text-[14px]">记一次互动</Typography.Text>
              <Form form={interactionForm} layout="vertical" className="!mt-2">
                <div className="grid grid-cols-[140px_1fr] gap-x-3">
                  <Form.Item name="day" label="日期" initialValue={dayjs()} rules={[{ required: true }]} className="!mb-2">
                    <DatePicker style={{ width: "100%" }} allowClear={false} />
                  </Form.Item>
                  <Form.Item name="kind" label="方式" initialValue="微信" className="!mb-2">
                    <Select options={INTERACTION_KINDS.map((k) => ({ value: k, label: `${INTERACTION_KIND_EMOJI[k] ?? ""} ${k}` }))} />
                  </Form.Item>
                </div>
                <Form.Item name="summary" label="聊了什么 / 下次要做什么" className="!mb-2">
                  <Input.TextArea rows={2} maxLength={1000} placeholder="可选" />
                </Form.Item>
                <Button
                  type="primary"
                  size="small"
                  icon={<PlusOutlined />}
                  loading={addInteraction.isPending}
                  onClick={() => void submitInteraction()}
                >
                  记上
                </Button>
              </Form>
            </section>

            {/* 互动记录 */}
            <section>
              <Typography.Text strong className="text-[14px]">
                互动记录（{detail.data.interactions.length}）
              </Typography.Text>
              {detail.data.interactions.length === 0 ? (
                <Empty className="py-8" image={Empty.PRESENTED_IMAGE_SIMPLE} description="还没有互动记录，上面记一条吧" />
              ) : (
                <ul className="mt-2 divide-y divide-black/5 dark:divide-white/5">
                  {detail.data.interactions.map((it: ContactInteraction) => (
                    <li key={it.id} className="group flex items-start gap-3 py-2.5">
                      <span className="mt-0.5 text-base">{INTERACTION_KIND_EMOJI[it.kind] ?? "📝"}</span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-[13px]">
                          <span className="font-medium">{it.kind}</span>
                          <span className="text-xs text-neutral-400">{it.day}</span>
                        </div>
                        {it.summary && (
                          <div className="mt-0.5 whitespace-pre-wrap text-[13px] text-neutral-600 dark:text-neutral-300">
                            {it.summary}
                          </div>
                        )}
                      </div>
                      <Popconfirm title="删除这条互动记录？" okText="删除" cancelText="取消" okButtonProps={{ danger: true }} onConfirm={() => detailId != null && removeInteraction.mutate({ id: detailId, iid: it.id })}>
                        <Button type="text" size="small" danger icon={<DeleteOutlined />} className="opacity-0 transition group-hover:opacity-100" aria-label="删除" />
                      </Popconfirm>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </Drawer>
    </div>
  );
}
