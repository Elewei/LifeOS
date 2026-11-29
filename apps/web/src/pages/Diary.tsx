import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Button, DatePicker, Empty, Input, Popconfirm, Segmented, Skeleton, Typography } from "antd";
import { DeleteOutlined, PlusOutlined, SaveOutlined } from "@ant-design/icons";
import { MOODS, MOOD_EMOJI, MOOD_LABEL, type Mood } from "@lifeos/shared";
import dayjs from "dayjs";
import { api } from "../lib/api";
import { prettyDay } from "../lib/format";
import type { DiaryEntry } from "../lib/types";
import { PageHeader } from "../components/PageHeader";

interface DraftState {
  id: number | null; // null = 新建
  day: dayjs.Dayjs;
  mood: Mood | undefined;
  heading: string;
  body: string;
}

const EMPTY_DRAFT = (): DraftState => ({ id: null, day: dayjs(), mood: undefined, heading: "", body: "" });

export function DiaryPage() {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [monthFilter, setMonthFilter] = useState<string>("all");
  const [draft, setDraft] = useState<DraftState>(EMPTY_DRAFT());
  const [dirty, setDirty] = useState(false);

  const entries = useQuery({
    queryKey: ["diary"],
    queryFn: () => api.get<DiaryEntry[]>("/diary"),
  });

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ["diary"] });
    void qc.invalidateQueries({ queryKey: ["overview"] });
  };

  const saveEntry = useMutation({
    mutationFn: (d: DraftState) => {
      const body = {
        day: d.day.format("YYYY-MM-DD"),
        mood: d.mood ?? undefined,
        heading: d.heading || undefined,
        body: d.body,
      };
      return d.id ? api.put<DiaryEntry>(`/diary/${d.id}`, body) : api.post<DiaryEntry>("/diary", body);
    },
    onSuccess: (saved, d) => {
      invalidate();
      setDirty(false);
      setDraft({ id: saved.id, day: dayjs(saved.day), mood: saved.mood ?? undefined, heading: saved.heading ?? "", body: saved.body });
      void message.success(d.id ? "已保存" : "已写下一篇");
    },
    onError: (e: Error) => void message.error(e.message),
  });
  const removeEntry = useMutation({
    mutationFn: (id: number) => api.del(`/diary/${id}`),
    onSuccess: (_data, id) => {
      invalidate();
      if (draft.id === id) setDraft(EMPTY_DRAFT());
      void message.success("已删除");
    },
  });

  /** 点列表载入；新建时若当天已有空草稿就复用 */
  const loadEntry = (e: DiaryEntry) => {
    setDraft({ id: e.id, day: dayjs(e.day), mood: e.mood ?? undefined, heading: e.heading ?? "", body: e.body });
    setDirty(false);
  };

  const patchDraft = (patch: Partial<DraftState>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setDirty(true);
  };

  // 打开页面时选中最新一篇
  useEffect(() => {
    if (!entries.isLoading && (entries.data ?? []).length > 0 && !dirty && draft.id === null && !draft.body) {
      loadEntry((entries.data ?? [])[0] as DiaryEntry);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries.isLoading, entries.data]);

  const visible = (entries.data ?? []).filter((e) => monthFilter === "all" || e.day.startsWith(monthFilter));
  const months = [...new Set((entries.data ?? []).map((e) => e.day.slice(0, 7)))].sort().reverse();

  return (
    <div>
      <PageHeader
        title="日记"
        description="写给未来某天的自己"
        extra={
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => {
              setDraft(EMPTY_DRAFT());
              setDirty(false);
            }}
          >
            写一篇
          </Button>
        }
      />

      <div className="mt-4 grid grid-cols-1 items-start gap-4 xl:grid-cols-3">
        {/* 左：列表 */}
        <section className="card-modern overflow-hidden xl:col-span-1">
          <header className="flex items-center justify-between px-4 pt-4">
            <Typography.Text strong className="text-[15px]">
              {visible.length} 篇
            </Typography.Text>
            <Segmented
              size="small"
              value={monthFilter}
              onChange={(v) => setMonthFilter(v as string)}
              options={[{ label: "全部", value: "all" }, ...months.map((m) => ({ label: m.slice(5) + "月", value: m }))]}
            />
          </header>
          {entries.isLoading ? (
            <div className="space-y-3 p-4">
              <Skeleton active paragraph={{ rows: 2 }} />
              <Skeleton active paragraph={{ rows: 2 }} />
            </div>
          ) : visible.length === 0 ? (
            <Empty className="py-12" image={Empty.PRESENTED_IMAGE_SIMPLE} description="还没有日记" />
          ) : (
            <ul className="max-h-[62vh] overflow-auto divide-y divide-black/5 px-2 py-2 dark:divide-white/5">
              {visible.map((e) => (
                <li key={e.id}>
                  <button
                    type="button"
                    onClick={() => loadEntry(e)}
                    className={`w-full rounded-xl px-3 py-3 text-left transition hover:bg-black/[0.03] dark:hover:bg-white/[0.04] ${
                      draft.id === e.id ? "bg-[rgba(16,185,129,0.08)]" : ""
                    }`}
                  >
                    <div className="flex items-center gap-2 text-[13px]">
                      <span>{e.mood ? MOOD_EMOJI[e.mood as Mood] : "📝"}</span>
                      <Typography.Text strong className="truncate">
                        {e.heading || "无题"}
                      </Typography.Text>
                      <Typography.Text type="secondary" className="ml-auto shrink-0 text-xs">
                        {prettyDay(e.day)}
                      </Typography.Text>
                    </div>
                    <Typography.Paragraph type="secondary" className="!mb-0 mt-1 text-xs" ellipsis={{ rows: 2 }}>
                      {e.body}
                    </Typography.Paragraph>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* 右：写作台 */}
        <section className="card-modern flex min-h-[60vh] flex-col p-5 xl:col-span-2">
          <div className="flex flex-wrap items-center gap-3">
            <DatePicker
              value={draft.day}
              allowClear={false}
              onChange={(d) => d && patchDraft({ day: d })}
              style={{ width: 150 }}
            />
            <Segmented
              value={draft.mood ?? ""}
              onChange={(v) => patchDraft({ mood: (v as Mood) || undefined })}
              options={[
                { label: "无", value: "" },
                ...MOODS.map((m) => ({ label: `${MOOD_EMOJI[m]} ${MOOD_LABEL[m]}`, value: m })),
              ]}
            />
            <div className="ml-auto flex items-center gap-2">
              {draft.id && (
                <Popconfirm
                  title="删除这篇日记？"
                  okText="删除"
                  cancelText="取消"
                  okButtonProps={{ danger: true }}
                  onConfirm={() => draft.id && removeEntry.mutate(draft.id)}
                >
                  <Button danger icon={<DeleteOutlined />}>
                    删除
                  </Button>
                </Popconfirm>
              )}
              <Button
                type="primary"
                icon={<SaveOutlined />}
                disabled={!dirty && draft.id !== null}
                loading={saveEntry.isPending}
                onClick={() => {
                  if (!draft.body.trim()) {
                    void message.warning("正文还空着呢");
                    return;
                  }
                  saveEntry.mutate(draft);
                }}
              >
                保存
              </Button>
            </div>
          </div>

          <Input
            variant="borderless"
            placeholder="标题（可留空）"
            className="!mt-4 !px-0 !text-[18px] !font-semibold"
            maxLength={120}
            value={draft.heading}
            onChange={(e) => patchDraft({ heading: e.target.value })}
          />
          <Input.TextArea
            variant="borderless"
            placeholder="今天过得怎么样？把值得留住的部分写下来……"
            className="!mt-2 flex-1 !px-0 !text-[14px] !leading-7"
            autoSize={{ minRows: 14 }}
            maxLength={20000}
            value={draft.body}
            onChange={(e) => patchDraft({ body: e.target.value })}
          />
          <div className="mt-2 text-right text-xs text-neutral-400">
            {draft.body.length} 字 {dirty ? "· 未保存" : draft.id ? "· 已保存" : "· 新日记"}
          </div>
        </section>
      </div>
    </div>
  );
}
