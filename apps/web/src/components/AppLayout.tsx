import { useEffect, useState } from "react";
import { Button, Menu, Tooltip, Typography } from "antd";
import {
  AimOutlined,
  BarChartOutlined,
  BellOutlined,
  BookOutlined,
  CalendarOutlined,
  CheckSquareOutlined,
  CloudDownloadOutlined,
  ContactsOutlined,
  EyeOutlined,
  FileTextOutlined,
  FireOutlined,
  FolderOutlined,
  HeartOutlined,
  MoonOutlined,
  SearchOutlined,
  SunOutlined,
  TeamOutlined,
  WalletOutlined,
} from "@ant-design/icons";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import type { ThemeMode } from "../hooks/useThemeMode";
import { CommandPalette } from "./CommandPalette";

const NAV_ITEMS = [
  {
    type: "group" as const,
    label: "日常",
    children: [
      { key: "/", icon: <SunOutlined />, label: "今日" },
      { key: "/tasks", icon: <CheckSquareOutlined />, label: "任务" },
      { key: "/calendar", icon: <CalendarOutlined />, label: "日历" },
      { key: "/habits", icon: <FireOutlined />, label: "习惯" },
    ],
  },
  {
    type: "group" as const,
    label: "记录",
    children: [
      { key: "/ledger", icon: <WalletOutlined />, label: "记账" },
      { key: "/diary", icon: <BookOutlined />, label: "日记" },
      { key: "/contacts", icon: <TeamOutlined />, label: "联系人" },
      { key: "/monitors", icon: <EyeOutlined />, label: "监控" },
      { key: "/health", icon: <HeartOutlined />, label: "健康" },
    ],
  },
  {
    type: "group" as const,
    label: "成长",
    children: [{ key: "/goals", icon: <AimOutlined />, label: "目标" }],
  },
  {
    type: "group" as const,
    label: "洞察",
    children: [
      { key: "/reports", icon: <BarChartOutlined />, label: "周报月报" },
      { key: "/backup", icon: <CloudDownloadOutlined />, label: "数据备份" },
    ],
  },
  {
    type: "group" as const,
    label: "沉淀",
    children: [{ key: "/notes", icon: <FileTextOutlined />, label: "知识库" }],
  },
  {
    type: "group" as const,
    label: "经营",
    children: [
      { key: "/projects", icon: <FolderOutlined />, label: "项目" },
      { key: "/leads", icon: <ContactsOutlined />, label: "线索" },
      { key: "/renewals", icon: <BellOutlined />, label: "到期提醒" },
    ],
  },
];

const TITLES: Record<string, string> = {
  "/": "今日 · LifeOS",
  "/tasks": "任务收集箱 · LifeOS",
  "/calendar": "任务日历 · LifeOS",
  "/habits": "习惯打卡 · LifeOS",
  "/ledger": "记账 · LifeOS",
  "/diary": "日记 · LifeOS",
  "/contacts": "联系人 · LifeOS",
  "/monitors": "监控提醒 · LifeOS",
  "/health": "健康记录 · LifeOS",
  "/goals": "目标进度 · LifeOS",
  "/projects": "项目档案 · LifeOS",
  "/notes": "知识库 · LifeOS",
  "/renewals": "到期提醒 · LifeOS",
  "/leads": "线索跟进 · LifeOS",
  "/reports": "周报月报 · LifeOS",
  "/backup": "数据备份 · LifeOS",
};

export function AppLayout({ mode, onToggleTheme }: { mode: ThemeMode; onToggleTheme: () => void }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const selected = `/${location.pathname.split("/")[1] ?? ""}`.replace(/\/+$/, "") || "/";

  useEffect(() => {
    document.title = TITLES[selected] ?? "LifeOS";
  }, [selected]);

  // ⌘K / Ctrl+K 唤起命令面板
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="flex h-full">
      <aside className="sider-nav flex w-56 shrink-0 flex-col px-3 py-4">
        {/* 品牌 */}
        <div className="mb-4 flex items-center gap-2.5 px-2">
          <span className="brand-chip text-base">🌿</span>
          <div className="leading-tight">
            <div className="text-[15px] font-semibold">LifeOS</div>
            <div className="text-xs text-neutral-500 dark:text-neutral-400">个人生活工作台</div>
          </div>
        </div>

        {/* 全局搜索入口 */}
        <Button
          type="text"
          onClick={() => setPaletteOpen(true)}
          className="mx-1 mb-3 !flex !items-center !justify-between !rounded-lg !border !border-black/5 !px-3 !py-1.5 !text-neutral-500 dark:!border-white/10"
          style={{ height: "auto" }}
        >
          <span className="flex items-center gap-2 text-[13px]">
            <SearchOutlined />
            搜索…
          </span>
          <span className="text-[11px] text-neutral-400">⌘K</span>
        </Button>

        {/* 导航 */}
        <Menu
          mode="inline"
          items={NAV_ITEMS}
          selectedKeys={[selected]}
          style={{ borderInlineEnd: "none", background: "transparent", flex: 1 }}
          onClick={({ key }) => navigate(key)}
        />

        {/* 底部：主题切换 */}
        <div className="card-modern mx-1 mt-2 flex items-center justify-between px-3 py-2.5">
          <Typography.Text type="secondary" className="text-xs">
            单用户 · 本地数据
          </Typography.Text>
          <Tooltip title={mode === "light" ? "切换深色" : "切换浅色"}>
            <button
              type="button"
              onClick={onToggleTheme}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-neutral-500 transition hover:bg-black/5 dark:text-neutral-300 dark:hover:bg-white/10"
              aria-label="切换主题"
            >
              {mode === "light" ? <MoonOutlined /> : <SunOutlined />}
            </button>
          </Tooltip>
        </div>
      </aside>

      <main className="min-h-0 flex-1 overflow-auto px-7 pb-8">
        <Outlet />
      </main>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
}
