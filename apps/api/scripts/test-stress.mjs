// 测试会写数据、改设置：默认指向一次性实例（scripts/with-test-instance.mjs 会自动起一个）
const BASE = process.argv[2] ?? "http://localhost:8199/api";
if (!process.env.LIFEOS_TEST_ALLOW_REAL && /:8100\b/.test(BASE)) {
  console.error("拒绝在 8100（日常开发实例，真实数据）上跑测试 —— 本脚本会写入数据。\n改用一次性实例：node scripts/with-test-instance.mjs <本脚本>\n确实要跑在真实库上：LIFEOS_TEST_ALLOW_REAL=1");
  process.exit(2);
}
const api = async (p, init) => {
  const r = await fetch(BASE + p, { ...init, headers: { "Content-Type": "application/json" } });
  if (!r.ok) throw new Error(`${p} HTTP ${r.status}`);
  return r.json();
};
const MARK = `stress-${Date.now()}`;
const N = 500;
console.log(`=== 压力测试：批量写入 ${N} 条任务 ===`);
const t0 = Date.now();
for (let i = 0; i < N; i += 50) {
  await Promise.all(Array.from({length: 50}, (_, j) =>
    api("/tasks", { method: "POST", body: JSON.stringify({ title: `${MARK}-${i+j}`, priority: "low", dueDay: "2026-12-20" }) })
  ));
}
const writeMs = Date.now() - t0;
console.log(`写入 ${N} 条：${writeMs}ms（${Math.round(writeMs/N)}ms/条）`);

const measure = async (path, label) => {
  const times = [];
  for (let i = 0; i < 10; i++) { const s = performance.now(); await api(path); times.push(Math.round(performance.now()-s)); }
  times.sort((a,b)=>a-b);
  console.log(`${label.padEnd(14)} p50:${String(times[5]).padStart(4)} p95:${String(times[9]).padStart(4)}ms`);
};
console.log("\n=== 大数据量下的接口响应 ===");
await measure("/tasks?view=all", "任务列表(全)");
await measure("/tasks?view=open", "任务列表(未完)");
await measure("/tasks/calendar?month=2026-12", "日历");
await measure("/overview/today", "今日聚合");
await measure("/search?q=stress", "搜索");
await measure("/backup/export", "全量导出");
await measure("/reports?kind=monthly", "月报");

const all = await api("/tasks?view=all");
console.log(`\n总任务数: ${all.length}`);

// 清理
console.log("\n清理...");
let cleaned = 0;
for (const t of all.filter(t => t.title.startsWith(MARK))) { await api(`/tasks/${t.id}`, { method: "DELETE" }); cleaned++; }
console.log(`已清理 ${cleaned} 条`);
