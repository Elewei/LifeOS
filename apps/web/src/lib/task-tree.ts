import type { Task } from "./types";

export interface TaskNode {
  task: Task;
  children: TaskNode[];
}

/** 父任务的子任务完成占比（0–100）；没有子任务返回 0 */
export function subPercent(t: Task): number {
  const total = t.subTotal ?? 0;
  return total ? Math.round(((t.subDone ?? 0) / total) * 100) : 0;
}

/**
 * 把平铺的任务列表组成树。
 * 只保留 satisfy 的顶层任务；子任务只要父任务在树里就一并带上
 * （子任务是否完成不参与筛选，否则"未完成"视图里会看不到已完成子任务对进度的影响）。
 * 列表接口已按"未完成在前 → 优先级 → 创建时间"排好序，这里保持相对顺序。
 */
export function buildTaskTree(tasks: Task[], satisfy: (t: Task) => boolean = () => true): TaskNode[] {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const childrenOf = new Map<number, Task[]>();
  for (const t of tasks) {
    // 父任务不在本批数据里（例如被筛选条件排除）时，按顶层处理，避免任务凭空消失
    if (t.parentId != null && byId.has(t.parentId)) {
      const arr = childrenOf.get(t.parentId) ?? [];
      arr.push(t);
      childrenOf.set(t.parentId, arr);
    }
  }
  const node = (task: Task): TaskNode => ({ task, children: (childrenOf.get(task.id) ?? []).map(node) });
  return tasks.filter((t) => t.parentId == null || !byId.has(t.parentId)).filter((t) => satisfy(t)).map(node);
}

export type BoardColumn = "todo" | "doing" | "done";

export const BOARD_COLUMNS: { key: BoardColumn; label: string; en: string }[] = [
  { key: "todo", label: "待办", en: "TODO" },
  { key: "doing", label: "进行中", en: "DOING" },
  { key: "done", label: "已完成", en: "DONE" },
];

/** 任务当前所在的看板列 */
export function columnOf(t: Task): BoardColumn {
  if (t.doneAt) return "done";
  return t.stage === "doing" ? "doing" : "todo";
}

const PRIORITY_RANK: Record<string, number> = { high: 0, normal: 1, low: 2 };

/** 未完成在前 → 优先级 → 新的在前（与 /tasks 列表接口的排序一致） */
export function sortTasks(tasks: Task[]): Task[] {
  return [...tasks].sort(
    (a, b) =>
      Number(Boolean(a.doneAt)) - Number(Boolean(b.doneAt)) ||
      (PRIORITY_RANK[a.priority] ?? 9) - (PRIORITY_RANK[b.priority] ?? 9) ||
      b.id - a.id,
  );
}
