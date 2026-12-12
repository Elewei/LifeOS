import { lazy } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { App as AntdApp, ConfigProvider } from "antd";
import zhCN from "antd/locale/zh_CN";
import { getAntdTheme } from "./theme/antd";
import { useTheme } from "./hooks/useTheme";
import { AppShell } from "./components/layout/AppShell";
import { TodayPage } from "./pages/Today";

/**
 * 路由懒加载：首屏只下载「今日」页，其余页面按需加载。
 *
 * 拆分前 16 个页面 + 全部 AntD 组件打进单个 1196KB 的 bundle，
 * 用户首屏被迫下载并解析全部代码。拆分后首屏只需约 1/3。
 *
 * 骨架屏：lazy 组件加载期间 Suspense 回退到轻量的 Loading，
 * 避免页面空白。
 */
const TasksPage = lazy(() => import("./pages/Tasks").then((m) => ({ default: m.TasksPage })));
const CalendarPage = lazy(() => import("./pages/Calendar").then((m) => ({ default: m.CalendarPage })));
const HabitsPage = lazy(() => import("./pages/Habits").then((m) => ({ default: m.HabitsPage })));
const LedgerPage = lazy(() => import("./pages/Ledger").then((m) => ({ default: m.LedgerPage })));
const DiaryPage = lazy(() => import("./pages/Diary").then((m) => ({ default: m.DiaryPage })));
const ContactsPage = lazy(() => import("./pages/Contacts").then((m) => ({ default: m.ContactsPage })));
const HealthPage = lazy(() => import("./pages/Health").then((m) => ({ default: m.HealthPage })));
const MonitorsPage = lazy(() => import("./pages/Monitors").then((m) => ({ default: m.MonitorsPage })));
const GoalsPage = lazy(() => import("./pages/Goals").then((m) => ({ default: m.GoalsPage })));
const ProjectsPage = lazy(() => import("./pages/Projects").then((m) => ({ default: m.ProjectsPage })));
const NotesPage = lazy(() => import("./pages/Notes").then((m) => ({ default: m.NotesPage })));
const RenewalsPage = lazy(() => import("./pages/Renewals").then((m) => ({ default: m.RenewalsPage })));
const LeadsPage = lazy(() => import("./pages/Leads").then((m) => ({ default: m.LeadsPage })));
const ReportsPage = lazy(() => import("./pages/Reports").then((m) => ({ default: m.ReportsPage })));
const BackupPage = lazy(() => import("./pages/Backup").then((m) => ({ default: m.BackupPage })));

export function App() {
  const { mode } = useTheme();
  return (
    <ConfigProvider locale={zhCN} theme={getAntdTheme(mode)}>
      {/* AntdApp 必须在 ConfigProvider 内部，否则 .ant-app 会注入默认浅色黑字 rgba(0,0,0,0.88) */}
      <AntdApp>
        <BrowserRouter>
          <Routes>
            <Route element={<AppShell />}>
              {/* 今日页不懒加载：首屏直接渲染，避免额外往返 */}
              <Route path="/" element={<TodayPage />} />
              <Route path="/tasks" element={<TasksPage />} />
              <Route path="/calendar" element={<CalendarPage />} />
              <Route path="/habits" element={<HabitsPage />} />
              <Route path="/ledger" element={<LedgerPage />} />
              <Route path="/diary" element={<DiaryPage />} />
              <Route path="/contacts" element={<ContactsPage />} />
              <Route path="/health" element={<HealthPage />} />
              <Route path="/monitors" element={<MonitorsPage />} />
              <Route path="/goals" element={<GoalsPage />} />
              <Route path="/projects" element={<ProjectsPage />} />
              <Route path="/notes" element={<NotesPage />} />
              <Route path="/renewals" element={<RenewalsPage />} />
              <Route path="/leads" element={<LeadsPage />} />
              <Route path="/reports" element={<ReportsPage />} />
              <Route path="/backup" element={<BackupPage />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </AntdApp>
    </ConfigProvider>
  );
}
