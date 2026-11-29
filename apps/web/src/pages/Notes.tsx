import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  App,
  Button,
  Empty,
  Input,
  Popconfirm,
  Segmented,
  Skeleton,
  Space,
  Tag,
  Typography,
} from "antd";
import {
  ArrowRightOutlined,
  DeleteOutlined,
  InboxOutlined,
  PlusOutlined,
  PushpinFilled,
  PushpinOutlined,
  SearchOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import { api } from "../lib/api";
import type { Note } from "../lib/types";
import { PageHeader } from "../components/PageHeader";

type View = "inbox" | "archive" | "all";

export function NotesPage() {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [view, setView] = useState<View>("inbox");
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [tag, setTag] = useState<string | undefined>();
  const [activeId, setActiveId] = useState<number | null>(null);

  // 草稿态：标题 / 标签 / 正文
  const [draft, setDraft] = useState<{ title: string; tags: string; body: string }>({
    title: "",
    tags: "",
    body: "",
  });
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);

  const params = new URLSearchParams();
  if (view !== "all") params.set("view", view);
  if (debouncedQ) params.set("q", debouncedQ);
  if (tag) params.set("tag", tag);

  const notes = useQuery({
    queryKey: ["notes", view, debouncedQ, tag],
    queryFn: () => api.get<Note[]>(`/notes?${params.toString()}`),
  });
  const tags = useQuery({ queryKey: ["note-tags"], queryFn: () => api.get<string[]>("/notes/tags") });

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ["notes"] });
    void qc.invalidateQueries({ queryKey: ["note-tags"] });
    void qc.invalidateQueries({ queryKey: ["overview"] });
  };

  const active = useMemo(() => (notes.data ?? []).find((n) => n.id === activeId) ?? null, [notes.data, activeId]);

  // 选中项变化时把内容灌进草稿
  useEffect(() => {
    if (active) {
      setDraft({ title: active.title, tags: active.tags ?? "", body: active.body });
      setCreating(false);
    }
  }, [active?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const create = useMutation({
    mutationFn: () =>
      api.post<Note>("/notes", {
        title: draft.title || "未命名笔记",
        tags: draft.tags || undefined,
        body: draft.body,
        inbox: true,
      }),
    onSuccess: (n) => {
      invalidate();
      setActiveId(n.id);
      setCreating(false);
      void message.success("已存入收件箱");
    },
    onError: (e: Error) => void message.error(e.message),
  });
  const save = useMutation({
    mutationFn: () =>
      api.patch(`/notes/${activeId}`, {
        title: draft.title || "未命名笔记",
        tags: draft.tags || null,
        body: draft.body,
      }),
    onSuccess: () => {
      invalidate();
      void message.success("已保存");
    },
    onError: (e: Error) => void message.error(e.message),
  });
  const settle = useMutation({
    mutationFn: (id: number) => api.post<{ inbox: boolean }>(`/notes/${id}/settle`),
    onSuccess: (r) => {
      invalidate();
      void message.success(r.inbox ? "已收回件箱" : "已沉淀到归档");
    },
  });
  const pin = useMutation({
    mutationFn: (n: Note) => api.patch(`/notes/${n.id}`, { pinned: !n.pinned }),
    onSuccess: invalidate,
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.del(`/notes/${id}`),
    onSuccess: () => {
      invalidate();
      setActiveId(null);
      void message.success("已删除");
    },
  });

  const startNew = () => {
    setActiveId(null);
    setCreating(true);
    setDraft({ title: "", tags: "", body: "" });
  };

  const dirty =
    active != null &&
    (draft.title !== active.title || draft.tags !== (active.tags ?? "") || draft.body !== active.body);

  return (
    <div>
      <PageHeader
        title="知识库"
        description="随手记进收件箱，理清了再沉淀归档"
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={startNew}>
            新建笔记
          </Button>
        }
      />

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Segmented
          value={view}
          onChange={(v) => {
            setView(v as View);
            setActiveId(null);
          }}
          options={[
            { label: "收件箱", value: "inbox" },
            { label: "已沉淀", value: "archive" },
            { label: "全部", value: "all" },
          ]}
        />
        <Input
          allowClear
          prefix={<SearchOutlined className="text-neutral-400" />}
          placeholder="搜标题与正文"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          style={{ width: 220 }}
        />
        <Space size={4} wrap>
          {(tags.data ?? []).slice(0, 8).map((t) => (
            <Tag.CheckableTag key={t} checked={tag === t} onChange={(c) => setTag(c ? t : undefined)}>
              {t}
            </Tag.CheckableTag>
          ))}
        </Space>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[340px_1fr]">
        {/* 左：列表 */}
        <div className="card-modern max-h-[calc(100vh-230px)] overflow-auto p-2">
          {notes.isLoading ? (
            <div className="p-3"><Skeleton active paragraph={{ rows: 5 }} /></div>
          ) : (notes.data ?? []).length === 0 ? (
            <Empty
              className="py-12"
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={view === "inbox" ? "收件箱是空的" : "这里还没有笔记"}
            />
          ) : (
            <ul className="divide-y divide-black/5 dark:divide-white/5">
              {(notes.data ?? []).map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => setActiveId(n.id)}
                    className={`w-full rounded-lg px-3 py-2.5 text-left transition ${
                      n.id === activeId ? "bg-emerald-600/[0.08]" : "hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      {n.pinned && <PushpinFilled className="text-[11px] text-amber-500" />}
                      <span className="truncate text-[13px] font-medium">{n.title}</span>
                    </div>
                    <div className="mt-0.5 line-clamp-1 text-xs text-neutral-500">
                      {n.body.replace(/[#>*`\-\s]+/g, " ").trim() || "（空白）"}
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-[11px] text-neutral-400">
                      <span>{dayjs(n.updatedAt).format("MM-DD HH:mm")}</span>
                      {n.tags && <span className="truncate">#{n.tags.split(",").join(" #")}</span>}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* 右：编辑器 */}
        <div className="card-modern flex min-h-[420px] flex-col p-5">
          {!active && !creating ? (
            <div className="flex flex-1 items-center justify-center">
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={
                  <span className="text-neutral-500">
                    <InboxOutlined className="mr-1" />
                    从左侧选一篇，或新建一篇
                  </span>
                }
              />
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2">
                <Input
                  variant="borderless"
                  placeholder="标题"
                  value={draft.title}
                  onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
                  className="!px-0 !text-lg !font-semibold"
                  maxLength={200}
                />
                <Space size={4}>
                  {active && (
                    <>
                      <Button
                        size="small"
                        icon={active.pinned ? <PushpinFilled /> : <PushpinOutlined />}
                        onClick={() => pin.mutate(active)}
                      >
                        {active.pinned ? "取消置顶" : "置顶"}
                      </Button>
                      <Button
                        size="small"
                        icon={<ArrowRightOutlined />}
                        onClick={() => settle.mutate(active.id)}
                      >
                        {active.inbox ? "沉淀归档" : "收回件箱"}
                      </Button>
                      <Popconfirm title="删除这篇笔记？" okText="删除" cancelText="取消" okButtonProps={{ danger: true }} onConfirm={() => remove.mutate(active.id)}>
                        <Button size="small" danger icon={<DeleteOutlined />} />
                      </Popconfirm>
                    </>
                  )}
                </Space>
              </div>

              <Input
                variant="borderless"
                placeholder="标签，逗号分隔（如：读书,灵感）"
                value={draft.tags}
                onChange={(e) => setDraft((d) => ({ ...d, tags: e.target.value }))}
                className="!px-0 !text-xs"
                maxLength={200}
              />

              <Input.TextArea
                className="!mt-2 flex-1 !border-0 !shadow-none"
                autoSize={{ minRows: 14 }}
                placeholder="写点什么…支持 Markdown 纯文本"
                value={draft.body}
                onChange={(e) => setDraft((d) => ({ ...d, body: e.target.value }))}
                maxLength={50000}
              />

              <footer className="mt-2 flex items-center justify-between border-t border-black/5 pt-3 dark:border-white/5">
                <Typography.Text type="secondary" className="text-xs">
                  {active ? `最后修改 ${dayjs(active.updatedAt).format("YYYY-MM-DD HH:mm")}` : "新笔记会先进收件箱"}
                </Typography.Text>
                <Space>
                  {active && active.inbox && <Tag className="!m-0">收件箱</Tag>}
                  {creating ? (
                    <Button type="primary" loading={create.isPending} onClick={() => create.mutate()}>
                      存入收件箱
                    </Button>
                  ) : (
                    <Button type="primary" disabled={!dirty} loading={save.isPending} onClick={() => save.mutate()}>
                      保存
                    </Button>
                  )}
                </Space>
              </footer>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
