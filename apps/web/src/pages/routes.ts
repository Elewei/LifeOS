import type { ComponentType } from "react";

/**
 * 页面代码的统一入口：路由懒加载、悬停预取、空闲预热都用这一份 loader。
 *
 * 每个页面是独立 chunk。首屏只下载「今日」，其余页面在鼠标悬停导航时
 * 或首屏渲染完后的空闲时段提前拉取，点进去时无需现下载。
 *
 * queryKey 预取见 SideNav 的 PREFETCH_ROUTES，键必须覆盖这里的全部路径。
 */
export const PAGE_LOADERS: Record<string, () => Promise<{ default: ComponentType }>> = {
  "/tasks": () => import("./Tasks").then((m) => ({ default: m.TasksPage })),
  "/calendar": () => import("./Calendar").then((m) => ({ default: m.CalendarPage })),
  "/habits": () => import("./Habits").then((m) => ({ default: m.HabitsPage })),
  "/ledger": () => import("./Ledger").then((m) => ({ default: m.LedgerPage })),
  "/diary": () => import("./Diary").then((m) => ({ default: m.DiaryPage })),
  "/contacts": () => import("./Contacts").then((m) => ({ default: m.ContactsPage })),
  "/health": () => import("./Health").then((m) => ({ default: m.HealthPage })),
  "/monitors": () => import("./Monitors").then((m) => ({ default: m.MonitorsPage })),
  "/goals": () => import("./Goals").then((m) => ({ default: m.GoalsPage })),
  "/projects": () => import("./Projects").then((m) => ({ default: m.ProjectsPage })),
  "/projects/:id": () => import("./ProjectDetail").then((m) => ({ default: m.ProjectDetailPage })),
  "/notes": () => import("./Notes").then((m) => ({ default: m.NotesPage })),
  "/renewals": () => import("./Renewals").then((m) => ({ default: m.RenewalsPage })),
  "/leads": () => import("./Leads").then((m) => ({ default: m.LeadsPage })),
  "/reports": () => import("./Reports").then((m) => ({ default: m.ReportsPage })),
  "/backup": () => import("./Backup").then((m) => ({ default: m.BackupPage })),
};

/** 预取某页的代码（不渲染）。重复调用无副作用：ES 模块只加载一次。 */
export function prefetchPageCode(path: string): void {
  const loader = PAGE_LOADERS[path];
  if (loader) void loader().catch(() => undefined);
}

/** 首屏渲染完后的空闲预热：逐个拉取全部页面代码，之后切换页面无需等待下载 */
export function warmupPageCode(): void {
  const paths = Object.keys(PAGE_LOADERS);
  const idle: (cb: () => void) => ReturnType<typeof setTimeout> =
    typeof window !== "undefined" && "requestIdleCallback" in window
      ? (cb) => (window as unknown as { requestIdleCallback: (cb: () => void) => number }).requestIdleCallback(() => cb())
      : (cb) => setTimeout(cb, 250);
  let i = 0;
  const next = () => {
    if (i >= paths.length) return;
    void PAGE_LOADERS[paths[i++] ?? ""]?.().catch(() => undefined);
    idle(next);
  };
  idle(next);
}
