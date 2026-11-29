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
}
