import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  App,
  AutoComplete,
  Button,
  Checkbox,
  DatePicker,
  Empty,
  Form,
  Input,
  Modal,
  Popconfirm,
  Segmented,
  Select,
  Spin,
  Tag,
  Typography,
} from "antd";
import { DeleteOutlined, EditOutlined, PlusOutlined } from "@ant-design/icons";
import { TASK_PRIORITIES, TASK_PRIORITY_LABEL, TASK_TAG_SUGGESTIONS } from "@lifeos/shared";
import dayjs from "dayjs";
import { api } from "../lib/api";
import { todayStr } from "../lib/format";
import type { Project, Task } from "../lib/types";
import { PageHeader } from "../components/PageHeader";

/** 新建/编辑共用表单字段（表单里日期是 Dayjs） */
interface TaskFormValues {
  title: string;
  notes?: string;
  priority: "low" | "normal" | "high";
  tag?: string;
  dueDay?: dayjs.Dayjs | null;
  projectId?: number | null;
}

/** 提交给 API 的 DTO（日期是字符串；priority 由后端默认 normal） */
interface TaskDto {
  title: string;
  notes?: string;
  priority?: "low" | "normal" | "high";
  tag?: string;
  dueDay?: string;
  projectId?: number | null;
}

const PRIORITY_COLOR: Record<"low" | "normal" | "high", string> = {
  low: "default",
  normal: "blue",
  high: "volcano",
};

export function TasksPage() {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [view, setView] = useState<string>("open");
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

  const tagOptions = useMemo(() => {
    const merged = [...TASK_TAG_SUGGESTIONS, ...(tags.data ?? [])];
    return [...new Set(merged)].map((t) => ({ value: t }));
  }, [tags.data]);

  const today = todayStr();

  return (
    <div>
      <PageHeader
        title="任务收集箱"
        description="先记下来，再排优先级 —— 别让想法散落在脑子里"
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={() => openEditor(null)}>
            新建任务
          </Button>
        }
      />

      {/* 快速收集 */}
      <div className="card-modern mt-4 flex items-center gap-3 px-4 py-3">
        <PlusOutlined style={{ color: "#10b981" }} />
        <Input
          variant="borderless"
          placeholder="想到什么就输进来，回车加入收集箱…"
          value={quickTitle}
          onChange={(e) => setQuickTitle(e.target.value)}
          onPressEnter={() => {
            const title = quickTitle.trim();
            if (title) createTask.mutate({ title });
          }}
          className="!text-[14px]"
        />
        <Button type="primary" size="small" disabled={!quickTitle.trim()} onClick={() => createTask.mutate({ title: quickTitle.trim() })}>
          收下
        </Button>
      </div>

      {/* 筛选 */}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Segmented
          value={view}
          onChange={(v) => setView(v as string)}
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
        {tasks.isFetching && <Spin size="small" />}
      </div>

      {/* 列表 */}
      <div className="card-modern mt-4 overflow-hidden px-2 py-1">
        {tasks.isLoading ? (
          <div className="py-16 text-center">
            <Spin />
          </div>
        ) : (tasks.data ?? []).length === 0 ? (
          <Empty className="py-12" image={Empty.PRESENTED_IMAGE_SIMPLE} description="这里空空如也" />
        ) : (
          <ul className="divide-y divide-black/5 dark:divide-white/5">
            {(tasks.data ?? []).map((t) => {
              const done = Boolean(t.doneAt);
              const overdue = !done && t.dueDay && t.dueDay < today;
              return (
                <li key={t.id} className="group flex items-center gap-3 px-3 py-3">
                  <Checkbox checked={done} onChange={() => toggleTask.mutate(t.id)} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`truncate text-[14px] ${done ? "text-neutral-400 line-through" : ""}`}
                      >
                        {t.title}
                      </span>
                      {t.priority !== "normal" && <Tag color={PRIORITY_COLOR[t.priority]}>{TASK_PRIORITY_LABEL[t.priority]}</Tag>}
                      {t.project && <Tag color="cyan" className="!m-0">{t.project.name}</Tag>}
                    </div>
                    {(t.notes || t.tag || t.dueDay) && (
                      <div className="mt-1 flex items-center gap-2 text-xs text-neutral-500">
                        {t.tag && <Tag className="!m-0">{t.tag}</Tag>}
                        {t.dueDay && (
                          <Typography.Text type={overdue ? "danger" : undefined} className="text-xs">
                            {overdue ? "逾期 " : "截止 "}
                            {t.dueDay.slice(5)}
                          </Typography.Text>
                        )}
                        {t.notes && <span className="truncate">{t.notes}</span>}
                      </div>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1 opacity-0 transition group-hover:opacity-100">
                    <Button
                      type="text"
                      size="small"
                      icon={<EditOutlined />}
                      onClick={() => openEditor(t)}
                      aria-label="编辑"
                    />
                    <Popconfirm
                      title="删除这条任务？"
                      okText="删除"
                      cancelText="取消"
                      okButtonProps={{ danger: true }}
                      onConfirm={() => removeTask.mutate(t.id)}
                    >
                      <Button type="text" size="small" danger icon={<DeleteOutlined />} aria-label="删除" />
                    </Popconfirm>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* 新建/编辑弹窗 */}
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
        <Form form={form} layout="vertical" className="!pt-2">
          <Form.Item name="title" label="标题" rules={[{ required: true, message: "标题不能为空" }]}>
            <Input placeholder="要做什么？" maxLength={200} />
          </Form.Item>
          <div className="grid grid-cols-2 gap-x-3">
            <Form.Item name="priority" label="优先级" initialValue="normal">
              <Select
                options={TASK_PRIORITIES.map((p) => ({ value: p, label: TASK_PRIORITY_LABEL[p] }))}
              />
            </Form.Item>
            <Form.Item name="tag" label="标签">
              <AutoComplete options={tagOptions} placeholder="工作 / 生活 / 学习…" maxLength={20} />
            </Form.Item>
          </div>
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
          <Form.Item name="notes" label="备注">
            <Input.TextArea rows={3} placeholder="补充细节（可选）" maxLength={2000} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
