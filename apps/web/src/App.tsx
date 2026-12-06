import { BrowserRouter, Route, Routes } from "react-router-dom";
import { ConfigProvider } from "antd";
import { getAntdTheme } from "./theme/antd";
import { useThemeMode } from "./hooks/useThemeMode";
import { AppLayout } from "./components/AppLayout";
import { TodayPage } from "./pages/Today";
import { TasksPage } from "./pages/Tasks";
import { CalendarPage } from "./pages/Calendar";
import { HabitsPage } from "./pages/Habits";
import { LedgerPage } from "./pages/Ledger";
import { DiaryPage } from "./pages/Diary";
import { GoalsPage } from "./pages/Goals";
import { MonitorsPage } from "./pages/Monitors";
import { HealthPage } from "./pages/Health";
import { ProjectsPage } from "./pages/Projects";
import { NotesPage } from "./pages/Notes";
import { RenewalsPage } from "./pages/Renewals";
import { LeadsPage } from "./pages/Leads";
import { ReportsPage } from "./pages/Reports";
import { BackupPage } from "./pages/Backup";
import { ContactsPage } from "./pages/Contacts";

export function App() {
  const { mode, toggle } = useThemeMode();

  return (
    <ConfigProvider theme={getAntdTheme(mode)}>
      <BrowserRouter>
        <Routes>
          <Route element={<AppLayout mode={mode} onToggleTheme={toggle} />}>
            <Route path="/" element={<TodayPage />} />
            <Route path="/tasks" element={<TasksPage />} />
            <Route path="/calendar" element={<CalendarPage />} />
            <Route path="/habits" element={<HabitsPage />} />
            <Route path="/ledger" element={<LedgerPage />} />
            <Route path="/diary" element={<DiaryPage />} />
            <Route path="/contacts" element={<ContactsPage />} />
            <Route path="/monitors" element={<MonitorsPage />} />
            <Route path="/health" element={<HealthPage />} />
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
