import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  App,
  Button,
  Checkbox,
  Drawer,
  Empty,
  Form,
  Input,
  Modal,
  Popconfirm,
  Segmented,
  Select,
  Skeleton,
  Tag,
  Tooltip,
  Typography,
} from "antd";
import { DeleteOutlined, EditOutlined, ExportOutlined, FolderOpenOutlined, PlusOutlined } from "@ant-design/icons";
import { api } from "../lib/api";
import type { LedgerEntry, Project, ProjectStatus, Task } from "../lib/types";
import { PageHeader } from "../components/PageHeader";

const STATUS_META: Record<ProjectStatus, { label: string; color: string }> = {
  active: { label: "进行中", color: "green" },
  idea: { label: "想法", color: "blue" },
  paused: { label: "暂停", color: "default" },
  done: { label: "已完成", color: "default" },
};

interface ProjectFormValues {
  name: string;
  status: ProjectStatus;
  nextAction?: string;
  dueDay?: string;
  entryUrl?: string;
  note?: string;
}

/** GET /projects/:id —— 项目下的任务与账单 */
interface ProjectDetail {
  project: Project;
  tasks: Task[];
  entries: LedgerEntry[];
}

function yuan(n: number): string {
  return `¥${n.toFixed(2)}`;
}

export function ProjectsPage() {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [filter, setFilter] = useState<"all" | ProjectStatus>("all");
  const [editing, setEditing] = useState<Project | null>(null);
  const [creating, setCreating] = useState(false);
  const [detailId, setDetailId] = useState<number | null>(null);
  const [form] = Form.useForm<ProjectFormValues>();

  const projects = useQuery({ queryKey: ["projects"], queryFn: () => api.get<Project[]>("/projects") });
  const detail = useQuery({
    queryKey: ["project-detail", detailId],
    queryFn: () => api.get<ProjectDetail>(`/projects/${detailId}`),
    enabled: detailId != null,
  });
  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ["projects"] });
    void qc.invalidateQueries({ queryKey: ["project-detail"] });
  };

  const toggleTask = useMutation({
    mutationFn: (id: number) => api.post(`/tasks/${id}/toggle`),
    onSuccess: invalidate,
  });

  const create = useMutation({
    mutationFn: (body: ProjectFormValues) => api.post("/projects", body),
    onSuccess: () => {
      invalidate();
      setCreating(false);
      void message.success("项目已建立");
    },
    onError: (e: Error) => void message.error(e.message),
  });
  const update = useMutation({
    mutationFn: ({ id, body }: { id: number; body: Partial<ProjectFormValues> }) => api.patch(`/projects/${id}`, body),
    onSuccess: () => {
      invalidate();
      setEditing(null);
      void message.success("已保存");
    },
    onError: (e: Error) => void message.error(e.message),
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.del(`/projects/${id}`),
    onSuccess: () => {
      invalidate();
      void message.success("已删除（任务与账单保留，仅解除关联）");
    },
  });

  const openEditor = (p: Project | null) => {
    if (p) {
      setEditing(p);
      form.setFieldsValue({
        name: p.name,
        status: p.status,
        nextAction: p.nextAction ?? undefined,
        dueDay: p.dueDay ?? undefined,
        entryUrl: p.entryUrl ?? undefined,
        note: p.note ?? undefined,
      });
    } else {
      setCreating(true);
      form.setFieldsValue({ name: "", status: "active", nextAction: undefined, dueDay: undefined, entryUrl: undefined, note: undefined });
    }
  };

  const submit = async () => {
    const values = await form.validateFields();
    if (editing) update.mutate({ id: editing.id, body: values });
    else create.mutate(values);
  };

  const rows = (projects.data ?? []).filter((p) => filter === "all" || p.status === filter);

  return (
    <div>
      <PageHeader
        title="项目档案"
        description="每个项目一个状态、一个下一步、一个入口"
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={() => openEditor(null)}>
            新建项目
          </Button>
        }
      />

      <div className="mt-3">
        <Segmented
          value={filter}
          onChange={(v) => setFilter(v as "all" | ProjectStatus)}
          options={[
            { label: "全部", value: "all" },
            { label: "进行中", value: "active" },
            { label: "想法", value: "idea" },
            { label: "暂停", value: "paused" },
            { label: "已完成", value: "done" },
          ]}
        />
      </div>

      {projects.isLoading ? (
        <div className="py-16 text-center"><Skeleton active paragraph={{ rows: 6 }} /></div>
      ) : rows.length === 0 ? (
        <div className="card-modern mt-4">
          <Empty className="py-14" image={Empty.PRESENTED_IMAGE_SIMPLE} description="还没有项目，先把正在推进的事登记进来" />
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
          {rows.map((p) => {
            const meta = STATUS_META[p.status];
            return (
              <section key={p.id} className="card-modern card-hover p-5">
                <header className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Typography.Text strong className="!text-[15px]">{p.name}</Typography.Text>
                      <Tag color={meta.color} className="!m-0">{meta.label}</Tag>
                    </div>
                    <div className="mt-1 text-xs text-neutral-500">
                      {p.nextAction ? `下一步：${p.nextAction}` : "还没写下下一步"}
                      {p.dueDay && <span className="ml-2 text-neutral-400">截止 {p.dueDay}</span>}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Tooltip title="查看任务与账单">
                      <Button type="text" size="small" icon={<FolderOpenOutlined />} onClick={() => setDetailId(p.id)} aria-label="详情" />
                    </Tooltip>
                    {p.entryUrl && (
                      <Tooltip title="打开入口">
                        <Button
                          type="text"
                          size="small"
                          icon={<ExportOutlined />}
                          onClick={() => window.open(p.entryUrl!, "_blank", "noopener")}
                        />
                      </Tooltip>
                    )}
                    <Button type="text" size="small" icon={<EditOutlined />} onClick={() => openEditor(p)} aria-label="编辑" />
                    <Popconfirm title="删除项目？关联的任务与账单会保留。" okText="删除" cancelText="取消" okButtonProps={{ danger: true }} onConfirm={() => remove.mutate(p.id)}>
                      <Button type="text" size="small" danger icon={<DeleteOutlined />} aria-label="删除" />
                    </Popconfirm>
                  </div>
                </header>

                <div className="mt-3 flex items-center gap-5 text-[13px]">
                  <span className="text-neutral-500">未完成任务 <b className="tabular-nums text-neutral-800 dark:text-neutral-100">{p.openTaskCount}</b></span>
                  <span className="text-neutral-500">收入 <b className="tabular-nums" style={{ color: "#059669" }}>{yuan(p.incomeYuan)}</b></span>
                  <span className="text-neutral-500">支出 <b className="tabular-nums text-neutral-800 dark:text-neutral-100">{yuan(p.expenseYuan)}</b></span>
                  <span className="ml-auto text-neutral-500">
                    盈亏{" "}
                    <b className="tabular-nums" style={{ color: p.profitYuan >= 0 ? "#059669" : "#dc2626" }}>
                      {p.profitYuan >= 0 ? "+" : ""}{yuan(p.profitYuan)}
                    </b>
                  </span>
                </div>

                {p.note && <p className="mt-2 line-clamp-2 text-xs text-neutral-500">{p.note}</p>}
              </section>
            );
          })}
        </div>
      )}

      <Modal
        title={editing ? "编辑项目" : "新建项目"}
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
          <div className="grid grid-cols-[1fr_120px] gap-x-3">
            <Form.Item name="name" label="项目名称" rules={[{ required: true, message: "名称不能为空" }]}>
              <Input placeholder="比如：LifeOS 迭代" maxLength={120} />
            </Form.Item>
            <Form.Item name="status" label="状态">
              <Select
                options={[
                  { value: "active", label: "进行中" },
                  { value: "idea", label: "想法" },
                  { value: "paused", label: "暂停" },
                  { value: "done", label: "已完成" },
                ]}
              />
            </Form.Item>
          </div>
          <Form.Item name="nextAction" label="下一步做什么">
            <Input placeholder="一句话写清下一个具体动作" maxLength={200} />
          </Form.Item>
          <div className="grid grid-cols-2 gap-x-3">
            <Form.Item name="dueDay" label="截止日期">
              <Input placeholder="YYYY-MM-DD" maxLength={10} />
            </Form.Item>
            <Form.Item name="entryUrl" label="入口地址（可选）">
              <Input placeholder="仓库 / 站点 / 后台" maxLength={500} />
            </Form.Item>
          </div>
          <Form.Item name="note" label="备注">
            <Input.TextArea rows={2} maxLength={1000} placeholder="范围、验收标准…（可选）" />
          </Form.Item>
        </Form>
      </Modal>

      {/* 项目详情抽屉：任务 + 账单 */}
      <Drawer
        title={detail.data?.project.name ?? "项目详情"}
        placement="right"
        width={520}
        open={detailId != null}
        onClose={() => setDetailId(null)}
      >
        {detail.isLoading || !detail.data ? (
          <Skeleton active paragraph={{ rows: 8 }} />
        ) : (
          <div className="flex flex-col gap-6">
            <section>
              <Typography.Text strong className="text-[14px]">
                任务（{detail.data.tasks.length}）
              </Typography.Text>
              {detail.data.tasks.length === 0 ? (
                <Empty className="py-6" image={Empty.PRESENTED_IMAGE_SIMPLE} description="这个项目下还没有任务" />
              ) : (
                <ul className="mt-2 divide-y divide-black/5 dark:divide-white/5">
                  {detail.data.tasks.map((t) => (
                    <li key={t.id} className="flex items-center gap-3 py-2.5">
                      <Checkbox checked={Boolean(t.doneAt)} onChange={() => toggleTask.mutate(t.id)} />
                      <span className={`min-w-0 flex-1 truncate text-[14px] ${t.doneAt ? "text-neutral-400 line-through" : ""}`}>
                        {t.title}
                      </span>
                      {t.dueDay && <span className="shrink-0 text-xs text-neutral-400">{t.dueDay.slice(5)}</span>}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section>
              <Typography.Text strong className="text-[14px]">
                收支（{detail.data.entries.length}）
              </Typography.Text>
              {detail.data.entries.length === 0 ? (
                <Empty className="py-6" image={Empty.PRESENTED_IMAGE_SIMPLE} description="这个项目下还没有账单" />
              ) : (
                <ul className="mt-2 divide-y divide-black/5 dark:divide-white/5">
                  {detail.data.entries.map((e) => (
                    <li key={e.id} className="flex items-center gap-3 py-2.5">
                      <div className="min-w-0 flex-1">
                        <div className="text-[14px]">{e.category}</div>
                        <div className="text-xs text-neutral-400">
                          {e.spentOn}
                          {e.memo && ` · ${e.memo}`}
                        </div>
                      </div>
                      <span className="tabular-nums text-[14px]" style={{ color: e.kind === "income" ? "#059669" : "inherit" }}>
                        {e.kind === "income" ? "+" : "-"}
                        {yuan(e.cents / 100)}
                      </span>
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
