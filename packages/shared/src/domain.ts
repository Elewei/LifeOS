/** 任务优先级 */
export const TASK_PRIORITIES = ["low", "normal", "high"] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];
export const TASK_PRIORITY_LABEL: Record<TaskPriority, string> = {
  low: "低",
  normal: "普通",
  high: "高",
};

/** 任务标签建议值（自由填写，不限制） */
export const TASK_TAG_SUGGESTIONS = ["工作", "生活", "学习", "健康"] as const;

/** 习惯节奏 */
export const HABIT_CADENCES = ["daily", "weekly"] as const;
export type HabitCadence = (typeof HABIT_CADENCES)[number];
export const HABIT_CADENCE_LABEL: Record<HabitCadence, string> = {
  daily: "每日",
  weekly: "每周",
};

/** 记账 —— 支出分类 */
export const EXPENSE_CATEGORIES = [
  "餐饮", "交通", "购物", "居住", "娱乐", "医疗", "学习", "人情", "宠物", "其他",
] as const;
/** 记账 —— 收入分类 */
export const INCOME_CATEGORIES = ["工资", "奖金", "理财", "副业", "其他"] as const;

/** 分类图标（展示用） */
export const LEDGER_CATEGORY_EMOJI: Record<string, string> = {
  餐饮: "🍜", 交通: "🚕", 购物: "🛍️", 居住: "🏠", 娱乐: "🎮",
  医疗: "💊", 学习: "📚", 人情: "🎁", 宠物: "🐱", 其他: "📦",
  工资: "💰", 奖金: "🧧", 理财: "📈", 副业: "🧑‍💻",
};

/** 日记心情（5 档） */
export const MOODS = ["great", "good", "meh", "low", "awful"] as const;
export type Mood = (typeof MOODS)[number];
export const MOOD_EMOJI: Record<Mood, string> = {
  great: "🤩",
  good: "🙂",
  meh: "😐",
  low: "😕",
  awful: "😫",
};
export const MOOD_LABEL: Record<Mood, string> = {
  great: "很棒",
  good: "不错",
  meh: "一般",
  low: "低落",
  awful: "糟糕",
};

/** 目标状态 */
export const GOAL_STATUSES = ["active", "done", "archived"] as const;
export type GoalStatus = (typeof GOAL_STATUSES)[number];
export const GOAL_STATUS_LABEL: Record<GoalStatus, string> = {
  active: "进行中",
  done: "已达成",
  archived: "已搁置",
};

/** 健康记录 —— 运动类型 */
export const EXERCISE_KINDS = ["跑步", "力量", "骑行", "游泳", "球类", "其他"] as const;
export type ExerciseKind = (typeof EXERCISE_KINDS)[number];

/** 健康目标基线（设计稿基线：周运动 150 分钟 / 睡眠 7.5h） */
export const HEALTH_GOALS = {
  weeklyExerciseMinutes: 150,
  sleepMinutes: 450, // 7.5h
  weightLossKgPerWeek: 0.5, // 参考缓降速度，仅用于解读提示
} as const;

/** 联系人关系类型 */
export const CONTACT_RELATIONS = ["家人", "朋友", "同事", "客户", "其他"] as const;
export type ContactRelation = (typeof CONTACT_RELATIONS)[number];

/** 互动方式 */
export const INTERACTION_KINDS = ["见面", "电话", "微信", "礼物", "其他"] as const;
export type InteractionKind = (typeof INTERACTION_KINDS)[number];

/** 互动方式图标（展示用） */
export const INTERACTION_KIND_EMOJI: Record<string, string> = {
  见面: "🤝", 电话: "📞", 微信: "💬", 礼物: "🎁", 其他: "📝",
};
