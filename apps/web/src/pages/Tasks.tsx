import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { App, AutoComplete, DatePicker, Form, Input, Modal, Popconfirm, Select } from "antd";
import { DeleteOutlined, EditOutlined } from "@ant-design/icons";
import { TASK_PRIORITIES, TASK_PRIORITY_LABEL } from "@lifeos/shared";
import dayjs from "dayjs";
import { api } from "../lib/api";
import { todayStr } from "../lib/format";
import type { Project, Task } from "../lib/types";
import { Button, Check, Chip, EmptyState, Loading, Panel, Priority, Row, Segmented } from "../components/ui";
import { useStagger } from "../components/motion/Reveal";
import { PageHead } from "../components/layout/PageHead";

interface TaskFormValues {
  title: string;
  notes?: string;
  priority: "low" | "normal" | "high";
  tag?: string;
  dueDay?: dayjs.Dayjs | null;
  projectId?: number | null;
}

interface TaskDto {
  title: string;
  notes?: string;
  priority?: "low" | "normal" | "high";
  tag?: string;
  dueDay?: string;
  projectId?: number | null;
}

type View = "open" | "done" | "all";

export function TasksPage() {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [view, setView] = useState<View>("open");
  const [tagFilter, setTagFilter] = useState<string | undefined>();
  const [projectFilter, setProjectFilter] = useState<string | undefined>();
  const [quickTitle, setQuickTitle] = useState("");
  const [editing, setEditing] = useState<Task | null>(null);
  const [creating, setCreating] = useState(false);
  const [form] = Form.useForm<TaskFormValues>();

  const tasks = useQuery({
    queryKey: ["tasks", view, tagFilter, projectFilter],
    queryFn: () =>
      api.get<Task[]>(
        `/tasks?view=${view}${tagFilter ? `&tag=${encodeURIComponent(tagFilter)}` : ""}${
          projectFilter ? `&projectId=${encodeURIComponent(projectFilter)}` : ""
        }`,
      ),
  });
  const tags = useQuery({ queryKey: ["task-tags"], queryFn: () => api.get<string[]>("/tasks/tags") });
  const projects = useQuery({ queryKey: ["projects"], queryFn: () => api.get<Project[]>("/projects") });
  const list = useStagger<HTMLDivElement>();

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ["tasks"] });
    void qc.invalidateQueries({ queryKey: ["overview"] });
    void qc.invalidateQueries({ queryKey: ["projects"] });
  };

  const createTask = useMutation({
    mutationFn: (body: TaskDto) => api.post<Task>("/tasks", body),
    onSuccess: () => {
      invalidate();
      setQuickTitle("");
      void message.success("已加入收集箱");
    },
    onError: (e: Error) => void message.error(e.message),
  });
  const toggleTask = useMutation({
    mutationFn: (id: number) => api.post(`/tasks/${id}/toggle`),
    onSuccess: invalidate,
  });
  const updateTask = useMutation({
    mutationFn: ({ id, body }: { id: number; body: TaskDto }) => api.patch<Task>(`/tasks/${id}`, body),
    onSuccess: () => {
      invalidate();
      setEditing(null);
      void message.success("已保存");
    },
    onError: (e: Error) => void message.error(e.message),
  });
  const removeTask = useMutation({
    mutationFn: (id: number) => api.del(`/tasks/${id}`),
    onSuccess: () => {
      invalidate();
      void message.success("已删除");
    },
  });

  const openEditor = (task: Task | null) => {
    if (task) {
      setEditing(task);
      form.setFieldsValue({
        title: task.title,
        notes: task.notes ?? undefined,
        priority: task.priority,
        tag: task.tag ?? undefined,
        dueDay: task.dueDay ? dayjs(task.dueDay) : null,
        projectId: task.projectId ?? null,
      });
    } else {
      setCreating(true);
      form.setFieldsValue({
        title: "",
        priority: "normal",
        dueDay: null,
        tag: undefined,
        notes: undefined,
        projectId: projectFilter && projectFilter !== "none" ? Number(projectFilter) : null,
      });
    }
  };

  const submitForm = async () => {
    const values = await form.validateFields();
    const body: TaskDto = {
      title: values.title,
      notes: values.notes || undefined,
      priority: values.priority,
      tag: values.tag || undefined,
      dueDay: values.dueDay ? (values.dueDay as dayjs.Dayjs).format("YYYY-MM-DD") : undefined,
      projectId: values.projectId ?? null,
    };
    if (editing) updateTask.mutate({ id: editing.id, body });
    else createTask.mutate(body);
  };

  const tagOptions = useMemo(() => (tags.data ?? []).map((t) => ({ value: t })), [tags.data]);
  const today = todayStr();
  const rows = tasks.data ?? [];

  return (
    <div>
      <PageHead
        eyebrow="INBOX"
        title="任务收集箱"
        desc="先记下来，再排优先级 —— 别让想法散落在脑子里"
        actions={<Button variant="primary" onClick={() => openEditor(null)}>新建任务</Button>}
      />

      {/* 快速收集 */}
      <div className="panel" style={{ marginTop: 14 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 14px" }}>
          <span className="mono" style={{ color: "var(--yellow-ink)" }}>
            &gt;_
          </span>
          <input
            className="input input--borderless"
            placeholder="想到什么就输进来，回车加入收集箱…"
            value={quickTitle}
            onChange={(e) => setQuickTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              const title = quickTitle.trim();
              if (title) createTask.mutate({ title });
            }}
          />
          <Button variant="ghost" disabled={!quickTitle.trim()} onClick={() => createTask.mutate({ title: quickTitle.trim() })}>
            收下
          </Button>
        </div>
      </div>

      <div className="filter-bar">
        <Segmented
          value={view}
          onChange={setView}
          options={[
            { label: "未完成", value: "open" },
            { label: "已完成", value: "done" },
            { label: "全部", value: "all" },
          ]}
        />
        <Select
          allowClear
          placeholder="按标签筛选"
          style={{ minWidth: 140 }}
          value={tagFilter}
          onChange={setTagFilter}
          options={(tags.data ?? []).map((t) => ({ label: t, value: t }))}
        />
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
        <span className="mono" style={{ marginLeft: "auto", fontSize: "var(--fs-xs)", color: "var(--text-3)" }}>
          {rows.length} 条
        </span>
      </div>

      <Panel no="01" title="任务列表" count={`${rows.length} 条`} className="mt-3">
        {tasks.isLoading ? (
          <Loading label="LOADING TASKS" />
        ) : rows.length === 0 ? (
          <EmptyState code="EMPTY">这里空空如也</EmptyState>
        ) : (
          <div ref={list.ref} className={list.className}>
            {rows.map((t) => {
              const done = Boolean(t.doneAt);
              const overdue = !done && t.dueDay && t.dueDay < today;
              return (
                <Row
                  key={t.id}
                  done={done}
                  title={t.title}
                  sub={t.notes ?? undefined}
                  right={
                    <span className="row-fields">
                      <Priority level={t.priority} />
                      {t.project && <Chip tone="blue">{t.project.name}</Chip>}
                      {t.tag && <Chip>{t.tag}</Chip>}
                      {t.dueDay && (
                        <span style={{ color: overdue ? "var(--orange)" : "var(--text-3)" }}>
                          {overdue ? "逾期 " : ""}
                          {t.dueDay.slice(5)}
                        </span>
                      )}
                      <Button variant="icon" ariaLabel="编辑" onClick={() => openEditor(t)} icon={<EditOutlined />} />
                      <Popconfirm
                        title="删除这条任务？"
                        okText="删除"
                        cancelText="取消"
                        okButtonProps={{ danger: true }}
                        onConfirm={() => removeTask.mutate(t.id)}
                      >
                        <Button variant="icon" ariaLabel="删除" className="is-danger" icon={<DeleteOutlined />} />
                      </Popconfirm>
                    </span>
                  }
                >
                  <Check checked={done} onChange={() => toggleTask.mutate(t.id)} label={t.title} />
                </Row>
              );
            })}
          </div>
        )}
      </Panel>

      <Modal
        title={editing ? "编辑任务" : "新建任务"}
        open={creating || Boolean(editing)}
        onCancel={() => {
          setCreating(false);
          setEditing(null);
        }}
        onOk={() => void submitForm()}
        okText={editing ? "保存" : "创建"}
        cancelText="取消"
        destroyOnHidden
        confirmLoading={updateTask.isPending || createTask.isPending}
      >
        <Form form={form} layout="vertical">
          <Form.Item name="title" label="标题" rules={[{ required: true, message: "标题不能为空" }]}>
            <Input placeholder="要做什么？" maxLength={200} />
          </Form.Item>
          <div className="grid grid-cols-2 gap-x-3">
            <Form.Item name="priority" label="优先级" initialValue="normal">
              <Select options={TASK_PRIORITIES.map((p) => ({ value: p, label: TASK_PRIORITY_LABEL[p] }))} />
            </Form.Item>
            <Form.Item name="tag" label="标签">
              <AutoComplete options={tagOptions} placeholder="工作 / 生活 / 学习…" maxLength={20} />
            </Form.Item>
          </div>
          <div className="grid grid-cols-2 gap-x-3">
            <Form.Item name="dueDay" label="截止日">
              <DatePicker style={{ width: "100%" }} placeholder="可选" />
            </Form.Item>
            <Form.Item name="projectId" label="所属项目（可选）">
              <Select
                allowClear
                placeholder="挂到某个项目下"
                options={(projects.data ?? []).map((p) => ({ label: p.name, value: p.id }))}
              />
            </Form.Item>
          </div>
          <Form.Item name="notes" label="备注">
            <Input.TextArea rows={3} placeholder="补充细节（可选）" maxLength={2000} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
