import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { App, DatePicker, Input, Popconfirm } from "antd";
import { DeleteOutlined } from "@ant-design/icons";
import { MOODS, MOOD_EMOJI, MOOD_LABEL, type Mood } from "@lifeos/shared";
import dayjs from "dayjs";
import { api } from "../lib/api";
import { prettyDay } from "../lib/format";
import type { DiaryEntry } from "../lib/types";
import { Button, EmptyState, Loading, Panel } from "../components/ui";
import { useStagger } from "../components/motion/Reveal";
import { PageHead } from "../components/layout/PageHead";

interface DraftState {
  id: number | null;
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
  const list = useStagger<HTMLDivElement>();

  const entries = useQuery({ queryKey: ["diary"], queryFn: () => api.get<DiaryEntry[]>("/diary") });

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

  const loadEntry = (e: DiaryEntry) => {
    setDraft({ id: e.id, day: dayjs(e.day), mood: e.mood ?? undefined, heading: e.heading ?? "", body: e.body });
    setDirty(false);
  };

  const patchDraft = (patch: Partial<DraftState>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setDirty(true);
  };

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
      <PageHead
        eyebrow="DIARY"
        title="日记"
        desc="写给未来某天的自己"
        actions={
          <Button
            variant="primary"
            onClick={() => {
              setDraft(EMPTY_DRAFT());
              setDirty(false);
            }}
          >
            写一篇
          </Button>
        }
      />

      <div className="cols" style={{ gridTemplateColumns: "minmax(0, 1fr) minmax(0, 2fr)" }}>
        {/* 左：列表 */}
        <Panel no="01" title="日记" count={`${visible.length} 篇`}>
          <div style={{ padding: "10px 14px", borderBottom: "1px solid var(--line)" }}>
            <div className="seg-ctl" style={{ flexWrap: "wrap" }}>
              <button type="button" className={monthFilter === "all" ? "on" : undefined} onClick={() => setMonthFilter("all")}>
                全部
              </button>
              {months.map((m) => (
                <button key={m} type="button" className={monthFilter === m ? "on" : undefined} onClick={() => setMonthFilter(m)}>
                  {m.slice(5)}月
                </button>
              ))}
            </div>
          </div>
          {entries.isLoading ? (
            <Loading label="LOADING" />
          ) : visible.length === 0 ? (
            <EmptyState code="NO ENTRIES">还没有日记</EmptyState>
          ) : (
            <div ref={list.ref} className={list.className} style={{ maxHeight: "calc(100vh - 300px)", overflowY: "auto" }}>
              {visible.map((e) => (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => loadEntry(e)}
                  style={{
                    display: "block",
                    width: "100%",
                    textAlign: "left",
                    padding: "11px 14px",
                    border: 0,
                    borderBottom: "1px solid var(--line)",
                    borderLeft: draft.id === e.id ? "var(--strong) solid var(--yellow)" : "var(--strong) solid transparent",
                    background: draft.id === e.id ? "var(--yellow-bg)" : "transparent",
                    cursor: "pointer",
                    fontFamily: "inherit",
                    color: "inherit",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 7, fontSize: "var(--fs-md)" }}>
                    <span>{e.mood ? MOOD_EMOJI[e.mood as Mood] : "📝"}</span>
                    <span className="row-title" style={{ fontWeight: 500 }}>
                      {e.heading || "无题"}
                    </span>
                    <span className="mono" style={{ marginLeft: "auto", fontSize: "var(--fs-xs)", color: "var(--text-3)", flexShrink: 0 }}>
                      {prettyDay(e.day)}
                    </span>
                  </div>
                  <div className="row-sub" style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", whiteSpace: "normal" }}>
                    {e.body}
                  </div>
                </button>
              ))}
            </div>
          )}
        </Panel>

        {/* 右：写作台 */}
        <section className="panel" style={{ display: "flex", flexDirection: "column", minHeight: "60vh" }}>
          <div className="panel-head">
            <span className="panel-no">02</span>
            <h2 className="panel-title">{draft.id ? "编辑" : "新日记"}</h2>
            <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <DatePicker value={draft.day} allowClear={false} onChange={(d) => d && patchDraft({ day: d })} style={{ width: 140 }} />
              {draft.id && (
                <Popconfirm
                  title="删除这篇日记？"
                  okText="删除"
                  cancelText="取消"
                  okButtonProps={{ danger: true }}
                  onConfirm={() => draft.id && removeEntry.mutate(draft.id)}
                >
                  <Button variant="icon" ariaLabel="删除" className="is-danger" icon={<DeleteOutlined />} />
                </Popconfirm>
              )}
              <Button
                variant="primary"
                disabled={(!dirty && draft.id !== null) || saveEntry.isPending}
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

          <div style={{ padding: "10px 14px", borderBottom: "1px solid var(--line)" }}>
            <div className="seg-ctl" style={{ flexWrap: "wrap" }}>
              <button type="button" className={!draft.mood ? "on" : undefined} onClick={() => patchDraft({ mood: undefined })}>
                无
              </button>
              {MOODS.map((m) => (
                <button key={m} type="button" className={draft.mood === m ? "on" : undefined} onClick={() => patchDraft({ mood: m })}>
                  {MOOD_EMOJI[m]} {MOOD_LABEL[m]}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", flex: 1, padding: "14px 16px" }}>
            <input
              className="input input--borderless"
              placeholder="标题（可留空）"
              value={draft.heading}
              onChange={(e) => patchDraft({ heading: e.target.value })}
              style={{ fontSize: "var(--fs-xl)", fontWeight: 500 }}
              maxLength={120}
            />
            <textarea
              className="textarea input--borderless"
              placeholder="今天过得怎么样？把值得留住的部分写下来……"
              value={draft.body}
              onChange={(e) => patchDraft({ body: e.target.value })}
              style={{ flex: 1, minHeight: 300, marginTop: 8, lineHeight: 1.8, fontSize: "var(--fs-md)" }}
              maxLength={20000}
            />
            <div className="mono" style={{ marginTop: 10, textAlign: "right", fontSize: "var(--fs-xs)", color: "var(--text-3)" }}>
              {draft.body.length} 字 {dirty ? "· 未保存" : draft.id ? "· 已保存" : "· 新日记"}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
