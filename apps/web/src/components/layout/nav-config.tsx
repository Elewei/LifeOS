import type { ReactNode } from "react";

/* ═══════════════════════════════════════════════════════════
   导航配置：分组 + 图标 + 计数
   图标统一 16×16 线性风格，1.3 描边
   ═══════════════════════════════════════════════════════════ */

const I = {
  today: (
    <>
      <rect x="2" y="2" width="12" height="12" />
      <path d="M2 6h12M6 2v4" />
    </>
  ),
  tasks: (
    <>
      <rect x="2.5" y="2.5" width="11" height="11" />
      <path d="M5 8.2l2 2 4-4.4" />
    </>
  ),
  calendar: (
    <>
      <rect x="2.5" y="3.5" width="11" height="10" />
      <path d="M2.5 6.5h11M5.5 2v3M10.5 2v3" />
    </>
  ),
  habits: (
    <>
      <circle cx="8" cy="8" r="6" />
      <path d="M8 4.5V8l2.5 2" />
    </>
  ),
  ledger: (
    <>
      <rect x="2" y="4" width="12" height="9" />
      <path d="M2 6.5h12M11 10h1.5" />
    </>
  ),
  diary: (
    <>
      <path d="M3 2.5h10v11H3zM5.5 5.5h5M5.5 8h5M5.5 10.5h3" />
    </>
  ),
  contacts: (
    <>
      <circle cx="6" cy="5.5" r="2.4" />
      <path d="M1.8 13.5c0-2.3 1.9-3.6 4.2-3.6s4.2 1.3 4.2 3.6" />
      <path d="M11 3.4a2.2 2.2 0 010 4.2M12.2 10.2c1.3.5 2 1.6 2 3.3" />
    </>
  ),
  health: <path d="M1.5 8h3l1.5-3.5 2.5 7 1.5-3.5h4.5" />,
  monitors: (
    <>
      <circle cx="8" cy="8" r="5.5" />
      <circle cx="8" cy="8" r="2" />
      <path d="M8 1v2M8 13v2M1 8h2M13 8h2" />
    </>
  ),
  goals: (
    <>
      <circle cx="8" cy="8" r="6" />
      <circle cx="8" cy="8" r="3.2" />
      <path d="M8 8l4-4" />
    </>
  ),
  reports: <path d="M2.5 13.5V7M6.5 13.5V3M10.5 13.5V9M14 13.5H1.5" />,
  backup: <path d="M8 2v7.5M4.8 6.6L8 9.8l3.2-3.2M2.5 12.5h11" />,
  notes: (
    <>
      <path d="M2 4.5l6-2.5 6 2.5v7l-6 2.5-6-2.5z" />
      <path d="M2 4.5l6 2.5 6-2.5M8 7v7" />
    </>
  ),
  projects: <path d="M2 4.5h4.5l1.5 2h6v6.5H2z" />,
  leads: (
    <>
      <path d="M8 2.5l5.5 3v5l-5.5 3-5.5-3v-5z" />
      <path d="M2.5 5.5l5.5 3 5.5-3M8 8.5v5" />
    </>
  ),
  renewals: <path d="M8 2a4.5 4.5 0 00-2.6 8.2v1.3h5.2v-1.3A4.5 4.5 0 008 2zM6 13.5h4" />,
} as const;

export interface NavItem {
  key: string;
  label: string;
  icon: ReactNode;
  /** 右侧计数（真实数据，不为氛围造数） */
  count?: string;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

function icon(children: ReactNode) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true">
      {children}
    </svg>
  );
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: "DAILY",
    items: [
      { key: "/", label: "今日", icon: icon(I.today) },
      { key: "/tasks", label: "任务", icon: icon(I.tasks) },
      { key: "/calendar", label: "日历", icon: icon(I.calendar) },
      { key: "/habits", label: "习惯", icon: icon(I.habits) },
    ],
  },
  {
    label: "RECORD",
    items: [
      { key: "/ledger", label: "记账", icon: icon(I.ledger) },
      { key: "/diary", label: "日记", icon: icon(I.diary) },
      { key: "/contacts", label: "联系人", icon: icon(I.contacts) },
      { key: "/health", label: "健康", icon: icon(I.health) },
      { key: "/monitors", label: "监控", icon: icon(I.monitors) },
    ],
  },
  {
    label: "GROWTH",
    items: [{ key: "/goals", label: "目标", icon: icon(I.goals) }],
  },
  {
    label: "INSIGHT",
    items: [
      { key: "/reports", label: "周报月报", icon: icon(I.reports) },
      { key: "/backup", label: "数据备份", icon: icon(I.backup) },
    ],
  },
  {
    label: "ARCHIVE",
    items: [
      { key: "/notes", label: "知识库", icon: icon(I.notes) },
      { key: "/projects", label: "项目", icon: icon(I.projects) },
      { key: "/leads", label: "线索", icon: icon(I.leads) },
      { key: "/renewals", label: "到期提醒", icon: icon(I.renewals) },
    ],
  },
];

/** 路由 → 页面标题 */
export const ROUTE_TITLES: Record<string, string> = {
  "/": "今日",
  "/tasks": "任务收集箱",
  "/calendar": "任务日历",
  "/habits": "习惯打卡",
  "/ledger": "记账",
  "/diary": "日记",
  "/contacts": "联系人",
  "/health": "健康记录",
  "/monitors": "监控提醒",
  "/goals": "目标进度",
  "/reports": "周报月报",
  "/backup": "数据备份",
  "/notes": "知识库",
  "/projects": "项目档案",
  "/leads": "线索跟进",
  "/renewals": "到期提醒",
};
