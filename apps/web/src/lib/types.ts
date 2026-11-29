/** 与 API 响应一一对应的类型（单用户，无分页会话概念） */

export interface Task {
  id: number;
  title: string;
  notes?: string | null;
  priority: "low" | "normal" | "high";
  tag?: string | null;
  dueDay?: string | null;
  doneAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface HabitItem {
  id: number;
  name: string;
  emoji: string;
  accent: string;
  cadence: "daily" | "weekly";
  weeklyGoal?: number | null;
  checkedToday: boolean;
  streak: number;
  weekCount: number;
  monthCount: number;
  /** 近 28 天打卡日（降序） */
  recentDays: string[];
}

export interface LedgerEntry {
  id: number;
  kind: "expense" | "income";
  cents: number;
  category: string;
  memo?: string | null;
  spentOn: string;
  createdAt: string;
}

export interface CategoryShare {
  category: string;
  cents: number;
  yuan: number;
  share: number;
}

export interface TrendPoint {
  month: string;
  incomeYuan: number;
  expenseYuan: number;
}

export interface LedgerSummary {
  month: string;
  incomeYuan: number;
  expenseYuan: number;
  balanceYuan: number;
  byCategory: CategoryShare[];
  trend: TrendPoint[];
  categories: { expense: readonly string[]; income: readonly string[] };
}

export interface DiaryEntry {
  id: number;
  day: string;
  mood?: "great" | "good" | "meh" | "low" | "awful" | null;
  heading?: string | null;
  body: string;
  createdAt: string;
  updatedAt: string;
}

export interface Goal {
  id: number;
  title: string;
  why?: string | null;
  targetValue: number;
  progressValue: number;
  unit?: string | null;
  deadline?: string | null;
  stage: "active" | "done" | "archived";
  createdAt: string;
  doneAt?: string | null;
}

export interface OverviewToday {
  tasks: {
    openCount: number;
    doneToday: number;
    overdueCount: number;
    topOpen: Task[];
  };
  habits: {
    total: number;
    doneToday: number;
    items: {
      id: number;
      name: string;
      emoji: string;
      accent: string;
      cadence: "daily" | "weekly";
      weeklyGoal?: number | null;
      checkedToday: boolean;
    }[];
  };
  ledger: {
    monthExpenseYuan: number;
    monthIncomeYuan: number;
    todayExpenseYuan: number;
  };
  diary: { id: number; day: string; mood?: string | null; heading?: string | null; body: string } | null;
  goals: {
    id: number;
    title: string;
    current: number;
    target: number;
    unit?: string | null;
    deadline?: string | null;
    percent: number;
  }[];
  monitors: {
    activeCount: number;
    alerts: {
      id: number;
      name: string;
      emoji: string;
      value: number;
      targetValue: number;
      unit?: string | null;
      reason: string;
    }[];
  };
}

/* ---------------- 监控 ---------------- */

export type MonitorSignal = "buy" | "watch" | "high" | "none" | "empty";

export interface MonitorAdvice {
  signal: MonitorSignal;
  label: string;
  reason: string;
  trend: "up" | "down" | "flat" | "unknown";
}

export interface MonitorPoint {
  value: number;
  takenAt: string;
}

export interface MonitorItem {
  id: number;
  name: string;
  emoji: string;
  unit?: string | null;
  rule: "below" | "above";
  targetValue?: number | null;
  source: "manual" | "url";
  fetchUrl?: string | null;
  fetchPath?: string | null;
  fetchHeaders?: string | null;
  intervalMin: number;
  status: "active" | "paused";
  lastFetchedAt?: string | null;
  lastError?: string | null;
  note?: string | null;
  currentValue?: number | null;
  lastRecordAt?: string | null;
  spark: MonitorPoint[];
  advice: MonitorAdvice;
}

export interface MonitorHistory {
  samples: { id: number; value: number; takenAt: string; source: string; memo?: string | null }[];
  stats: { count: number; current?: number | null; min?: number | null; max?: number | null; avg?: number | null };
  advice: MonitorAdvice;
}

// ---------- LifeOS 补充模块 ----------

export type ProjectStatus = "idea" | "active" | "paused" | "done";

export interface Project {
  id: number;
  name: string;
  status: ProjectStatus;
  nextAction: string | null;
  dueDay: string | null;
  entryUrl: string | null;
  note: string | null;
  openTaskCount: number;
  incomeYuan: number;
  expenseYuan: number;
  profitYuan: number;
}

export interface Note {
  id: number;
  title: string;
  body: string;
  tags: string | null;
  inbox: boolean;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
}

export type RenewalCategory = "domain" | "cert" | "subscription" | "contract" | "account" | "other";

export interface Renewal {
  id: number;
  name: string;
  category: RenewalCategory;
  category_label: string;
  dueDay: string;
  remindDaysBefore: number;
  cycleDays: number | null;
  note: string | null;
  daysLeft: number;
  expiring: boolean;
  overdue: boolean;
}

export type LeadStatus = "open" | "won" | "lost";

export interface Lead {
  id: number;
  name: string;
  source: string | null;
  projectId: number | null;
  projectName: string | null;
  lastTouchDay: string | null;
  nextAction: string | null;
  amountYuan: number | null;
  status: LeadStatus;
  status_label: string;
  note: string | null;
}

export interface WeeklyReport {
  periodKey: string;
  kind: "weekly" | "monthly";
  bounds: { start: string; end: string };
  tasks: { done: number; created: number; overdue: number };
  habits: { checkCount: number; items: Array<{ name: string; emoji: string; weekCount: number }> };
  ledger: { incomeYuan: number; expenseYuan: number; balanceYuan: number };
  notes: { created: number };
  monitors: {
    buyAlerts: Array<{
      id: number;
      name: string;
      emoji: string;
      value: number | null;
      targetValue: number | null;
      unit: string | null;
      reason: string;
    }>;
  };
  reflection: { id: number; content: string } | null;
}
