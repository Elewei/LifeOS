import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Empty, Input, Modal, Spin, Tag, Typography } from "antd";
import { SearchOutlined } from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import type { SearchHit, SearchResult } from "../lib/types";

/** 分组图标（纯文本符号，避免额外依赖） */
const GROUP_ICON: Record<string, string> = {
  tasks: "✓",
  notes: "✎",
  contacts: "☺",
  diary: "☷",
  ledger: "¥",
  projects: "▣",
  goals: "◎",
  habits: "↻",
  renewals: "⏰",
  leads: "◈",
};

/** 快捷导航：没输入关键词时展示 */
const QUICK_NAV: { label: string; route: string }[] = [
  { label: "今日", route: "/" },
  { label: "任务", route: "/tasks" },
  { label: "日历", route: "/calendar" },
  { label: "习惯", route: "/habits" },
  { label: "记账", route: "/ledger" },
  { label: "日记", route: "/diary" },
  { label: "联系人", route: "/contacts" },
  { label: "健康", route: "/health" },
  { label: "目标", route: "/goals" },
  { label: "知识库", route: "/notes" },
  { label: "项目", route: "/projects" },
  { label: "周报月报", route: "/reports" },
  { label: "数据备份", route: "/backup" },
];

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [cursor, setCursor] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 180);
    return () => clearTimeout(t);
  }, [q]);

  // 每次打开都清空
  useEffect(() => {
    if (open) {
      setQ("");
      setDebounced("");
      setCursor(0);
    }
  }, [open]);

  const searching = debounced.length > 0;
  const result = useQuery({
    queryKey: ["search", debounced],
    queryFn: () => api.get<SearchResult>(`/search?q=${encodeURIComponent(debounced)}`),
    enabled: open && searching,
  });

  /** 扁平化命中列表，供上下键移动 */
  const flat: SearchHit[] = useMemo(
    () => (result.data?.groups ?? []).flatMap((g) => g.items),
    [result.data],
  );

  // 关键词变化后光标归零
  useEffect(() => setCursor(0), [debounced]);

  const go = (route: string) => {
    onClose();
    navigate(route);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const max = searching ? flat.length : QUICK_NAV.length;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setCursor((c) => (max ? (c + 1) % max : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setCursor((c) => (max ? (c - 1 + max) % max : 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (searching) {
        const hit = flat[cursor];
        if (hit) go(hit.route);
      } else {
        const nav = QUICK_NAV[cursor];
        if (nav) go(nav.route);
      }
    }
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      destroyOnHidden
      width={640}
      styles={{ body: { padding: 0 } }}
      title={null}
      closable={false}
    >
      <div className="flex items-center gap-2 border-b border-black/5 px-4 py-3 dark:border-white/10">
        <SearchOutlined style={{ color: "#10b981" }} />
        <Input
          variant="borderless"
          autoFocus
          placeholder="搜任务、笔记、联系人、账单、日记、项目…（↑↓ 选择，回车跳转）"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={onKeyDown}
          className="!text-[14px]"
        />
        {result.isFetching && <Spin size="small" />}
        <Typography.Text type="secondary" className="shrink-0 text-[11px]">
          ESC
        </Typography.Text>
      </div>

      <div className="max-h-[420px] overflow-auto px-2 py-2">
        {!searching ? (
          <>
            <div className="px-2 pb-1 text-[11px] text-neutral-400">快捷导航</div>
            <div className="flex flex-wrap gap-1.5 px-2 pb-1">
              {QUICK_NAV.map((nav, i) => (
                <button
                  key={nav.route}
                  type="button"
                  onClick={() => go(nav.route)}
                  onMouseEnter={() => setCursor(i)}
                  className={`rounded-lg px-2.5 py-1.5 text-[13px] transition ${
                    cursor === i
                      ? "bg-emerald-600/[0.12] text-emerald-700 dark:text-emerald-400"
                      : "hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
                  }`}
                >
                  {nav.label}
                </button>
              ))}
            </div>
          </>
        ) : result.isLoading ? (
          <div className="py-12 text-center">
            <Spin />
          </div>
        ) : flat.length === 0 ? (
          <Empty className="py-10" image={Empty.PRESENTED_IMAGE_SIMPLE} description={`没找到和「${debounced}」有关的内容`} />
        ) : (
          (result.data?.groups ?? []).map((g) => (
            <div key={g.type} className="mb-2">
              <div className="px-2 pb-1 text-[11px] text-neutral-400">
                {g.label} · {g.items.length}
              </div>
              <ul>
                {g.items.map((hit) => {
                  const idx = flat.indexOf(hit);
                  const active = idx === cursor;
                  return (
                    <li key={`${hit.type}-${hit.id}`}>
                      <button
                        type="button"
                        onClick={() => go(hit.route)}
                        onMouseEnter={() => setCursor(idx)}
                        className={`flex w-full items-start gap-2.5 rounded-lg px-2 py-2 text-left transition ${
                          active ? "bg-emerald-600/[0.1]" : "hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
                        }`}
                      >
                        <span className="mt-0.5 w-4 shrink-0 text-center text-[13px] text-neutral-400">
                          {GROUP_ICON[hit.type] ?? "•"}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-medium">{hit.title}</span>
                          {hit.subtitle && (
                            <span className="mt-0.5 block truncate text-[11px] text-neutral-500">{hit.subtitle}</span>
                          )}
                        </span>
                        <Tag className="!m-0 shrink-0 text-[11px]">{hit.label}</Tag>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))
        )}
      </div>
    </Modal>
  );
}
