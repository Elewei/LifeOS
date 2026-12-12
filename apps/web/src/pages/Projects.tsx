import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Drawer, Form, Input, Modal, Popconfirm, Select } from "antd";
import { DeleteOutlined, EditOutlined, ExportOutlined, FolderOpenOutlined } from "@ant-design/icons";
import { api } from "../lib/api";
import type { LedgerEntry, Project, ProjectDetail, ProjectStatus, Task } from "../lib/types";
import { Button, Check, Chip, EmptyState, Loading, Panel, Row, SkeletonCards } from "../components/ui";
import { useStagger } from "../components/motion/Reveal";
import { PageHead } from "../components/layout/PageHead";

interface ProjectFormValues {
  name: string;
  status: ProjectStatus;
  nextAction?: string;
  dueDay?: string;
  entryUrl?: string;
  note?: string;
}

const STATUS_META: Record<ProjectStatus, { label: string; tone: "yellow" | "blue" | "default" | "green" }> = {
  active: { label: "进行中", tone: "yellow" },
  idea: { label: "想法", tone: "blue" },
  paused: { label: "暂停", tone: "default" },
  done: { label: "已完成", tone: "green" },
};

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
  const grid = useStagger<HTMLDivElement>();

  const projects = useQuery({ queryKey: ["projects"], queryFn: () => api.get<Project[]>("/projects") });
  const detail = useQuery({
    queryKey: ["project-detail", detailId],
    queryFn: () => api.get<ProjectDetail>(`/projects/${detailId}`),
    enabled: detailId != null,
  });
  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ["projects"] });
    void qc.invalidateQueries({ queryKey: ["project-detail"] });
    void qc.invalidateQueries({ queryKey: ["overview"] });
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
      <PageHead
        eyebrow="PROJECTS"
        title="项目档案"
        desc="每个项目一个状态、一个下一步、一个入口"
        actions={<Button variant="primary" onClick={() => openEditor(null)}>新建项目</Button>}
      />

      <div className="filter-bar">
        <div className="seg-ctl">
          <button type="button" className={filter === "all" ? "on" : undefined} onClick={() => setFilter("all")}>
            全部
          </button>
          {(Object.keys(STATUS_META) as ProjectStatus[]).map((s) => (
            <button key={s} type="button" className={filter === s ? "on" : undefined} onClick={() => setFilter(s)}>
              {STATUS_META[s].label}
            </button>
          ))}
        </div>
        <span className="mono" style={{ marginLeft: "auto", fontSize: "var(--fs-xs)", color: "var(--text-3)" }}>
          {rows.length} 个
        </span>
      </div>

      {projects.isLoading ? (
        <SkeletonCards count={3} />
      ) : rows.length === 0 ? (
        <div className="panel" style={{ marginTop: 14 }}>
          <EmptyState code="NO PROJECTS">还没有项目，先把正在推进的事登记进来</EmptyState>
        </div>
      ) : (
        <div ref={grid.ref} className={`card-grid ${grid.className}`}>
          {rows.map((p) => {
            const meta = STATUS_META[p.status];
            return (
              <article className="card" key={p.id}>
                <div className="card-head">
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <h3 className="card-title">{p.name}</h3>
                      <Chip tone={meta.tone === "default" ? "default" : meta.tone}>{meta.label}</Chip>
                    </div>
                    <div className="card-meta">
                      <span>{p.nextAction ? `下一步：${p.nextAction}` : "还没写下下一步"}</span>
                      {p.dueDay && <span>截止 {p.dueDay}</span>}
                    </div>
                  </div>
                  <div className="card-actions">
                    <Button variant="icon" ariaLabel="详情" onClick={() => setDetailId(p.id)} icon={<FolderOpenOutlined />} />
                    {p.entryUrl && (
                      <Button
                        variant="icon"
                        ariaLabel="打开入口"
                        onClick={() => window.open(p.entryUrl!, "_blank", "noopener")}
                        icon={<ExportOutlined />}
                      />
                    )}
                    <Button variant="icon" ariaLabel="编辑" onClick={() => openEditor(p)} icon={<EditOutlined />} />
                    <Popconfirm
                      title="删除项目？"
                      description="关联的任务与账单会保留。"
                      okText="删除"
                      cancelText="取消"
                      okButtonProps={{ danger: true }}
                      onConfirm={() => remove.mutate(p.id)}
                    >
                      <Button variant="icon" ariaLabel="删除" className="is-danger" icon={<DeleteOutlined />} />
                    </Popconfirm>
                  </div>
                </div>

                <div className="card-foot">
                  <span>
                    未完成任务 <b>{p.openTaskCount}</b>
                  </span>
                  <span>
                    收入 <b style={{ color: "var(--green)" }}>{yuan(p.incomeYuan)}</b>
                  </span>
                  <span>
                    支出 <b>{yuan(p.expenseYuan)}</b>
                  </span>
                  <span style={{ marginLeft: "auto" }}>
                    盈亏{" "}
                    <b style={{ color: p.profitYuan >= 0 ? "var(--green)" : "var(--red)" }}>
                      {p.profitYuan >= 0 ? "+" : ""}
                      {yuan(p.profitYuan)}
                    </b>
                  </span>
                </div>

                {p.note && (
                  <div
                    style={{
                      marginTop: 10,
                      fontSize: "var(--fs-xs)",
                      color: "var(--text-3)",
                      display: "-webkit-box",
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: "vertical",
                      overflow: "hidden",
                    }}
                  >
                    {p.note}
                  </div>
                )}
              </article>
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
        <Form form={form} layout="vertical">
          <div className="grid grid-cols-[1fr_120px] gap-x-3">
            <Form.Item name="name" label="项目名称" rules={[{ required: true, message: "名称不能为空" }]}>
              <Input placeholder="比如：LifeOS 迭代" maxLength={120} />
            </Form.Item>
            <Form.Item name="status" label="状态">
              <Select
                options={(Object.keys(STATUS_META) as ProjectStatus[]).map((s) => ({ value: s, label: STATUS_META[s].label }))}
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

      <Drawer
        title={detail.data?.project.name ?? "项目详情"}
        placement="right"
        width={520}
        open={detailId != null}
        onClose={() => setDetailId(null)}
      >
        {detail.isLoading || !detail.data ? (
          <Loading label="LOADING" />
        ) : (
          <div>
            <div className="drawer-sec">
              <h3 className="drawer-sec-title">任务（{detail.data.tasks.length}）</h3>
              {detail.data.tasks.length === 0 ? (
                <EmptyState code="NO TASKS">这个项目下还没有任务</EmptyState>
              ) : (
                <div className="panel">
                  {detail.data.tasks.map((t: Task) => (
                    <Row
                      key={t.id}
                      done={Boolean(t.doneAt)}
                      title={t.title}
                      right={t.dueDay ? <span style={{ color: "var(--text-3)" }}>{t.dueDay.slice(5)}</span> : undefined}
                    >
                      <Check checked={Boolean(t.doneAt)} onChange={() => toggleTask.mutate(t.id)} label={t.title} />
                    </Row>
                  ))}
                </div>
              )}
            </div>

            <div className="drawer-sec">
              <h3 className="drawer-sec-title">收支（{detail.data.entries.length}）</h3>
              {detail.data.entries.length === 0 ? (
                <EmptyState code="NO ENTRIES">这个项目下还没有账单</EmptyState>
              ) : (
                <div className="panel">
                  {detail.data.entries.map((e: LedgerEntry) => (
                    <Row
                      key={e.id}
                      title={e.category}
                      sub={`${e.spentOn}${e.memo ? ` · ${e.memo}` : ""}`}
                      right={
                        <span className="mono" style={{ color: e.kind === "income" ? "var(--green)" : "var(--text)" }}>
                          {e.kind === "income" ? "+" : "-"}
                          {yuan(e.cents / 100)}
                        </span>
                      }
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
