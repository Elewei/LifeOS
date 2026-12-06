import { BrowserRouter, Route, Routes } from "react-router-dom";
import { ConfigProvider } from "antd";
import zhCN from "antd/locale/zh_CN";
import { getAntdTheme } from "./theme/antd";
import { useTheme } from "./hooks/useTheme";
import { AppShell } from "./components/layout/AppShell";
import { TodayPage } from "./pages/Today";
import { TasksPage } from "./pages/Tasks";
import { CalendarPage } from "./pages/Calendar";
import { HabitsPage } from "./pages/Habits";
import { LedgerPage } from "./pages/Ledger";
import { DiaryPage } from "./pages/Diary";
import { ContactsPage } from "./pages/Contacts";
import { HealthPage } from "./pages/Health";
import { MonitorsPage } from "./pages/Monitors";
import { GoalsPage } from "./pages/Goals";
import { ProjectsPage } from "./pages/Projects";
import { NotesPage } from "./pages/Notes";
import { RenewalsPage } from "./pages/Renewals";
import { LeadsPage } from "./pages/Leads";
import { ReportsPage } from "./pages/Reports";
import { BackupPage } from "./pages/Backup";

export function App() {
  const { mode } = useTheme();
  return (
    <ConfigProvider locale={zhCN} theme={getAntdTheme(mode)}>
      <BrowserRouter>
        <Routes>
          <Route element={<AppShell />}>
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
    </ConfigProvider>
  );
}
