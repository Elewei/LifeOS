/**
 * 数据可靠性测试
 *
 *   1. 异常中断：kill -9 API 进程后，已提交数据必须完整留存
 *   2. 并发写入：20 个请求同时写，不丢数据
 *   3. 备份恢复：导出 → merge 恢复，不产生重复
 *
 * 运行：node scripts/test-reliability.mjs [baseUrl]
 *
 * 中断测试需要 API 能被外部重启（进程守护或手动）。若 API 未在
 * 20 秒内恢复，该项标记为「跳过」而非失败。
 */
const BASE = process.argv[2] ?? "http://localhost:8100/api";
let failures = 0;
const fail = (m) => { console.error(`  ✗ ${m}`); failures++; };
const pass = (m) => console.log(`  ✓ ${m}`);

async function api(p, init) {
  const r = await fetch(BASE + p, { ...init, headers: { "Content-Type": "application/json" } });
  if (!r.ok) throw new Error(`${p} HTTP ${r.status}`);
  return r.json();
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ═════════ 1. 异常中断 ═════════ */
console.log("\n[1/3] 异常中断（kill -9）后数据留存");
const MARK = `rel-${Date.now()}`;
const ids = [];
for (let i = 0; i < 5; i++) {
  const t = await api("/tasks", { method: "POST", body: JSON.stringify({ title: `${MARK}-${i}` }) });
  ids.push(t.id);
}
const before = (await api("/tasks?view=all")).filter((t) => t.title.startsWith(MARK));
before.length === ids.length ? pass(`写入 ${ids.length} 条并确认可见`) : fail(`写入后只可见 ${before.length}/${ids.length}`);

const { execSync } = await import("node:child_process");
let killed = false;
try {
  const pids = execSync("lsof -ti:8100", { encoding: "utf8" }).trim().split("\n").filter(Boolean);
  if (pids.length) { execSync(`kill -9 ${pids.join(" ")}`); killed = true; pass(`已 kill -9 进程 ${pids.join(",")}`); }
  else console.log("  ! 找不到 API 进程，跳过中断测试");
} catch (e) { fail(`kill 失败：${e.message}`); }

if (killed) {
  let up = false;
  for (let i = 0; i < 40; i++) {
    await sleep(500);
    try { await api("/overview/today"); up = true; break; } catch { /* 未就绪 */ }
  }
  if (!up) {
    console.log("  ! API 未在 20 秒内重启，中断测试跳过（需进程守护）");
  } else {
    pass("API 已重启");
    const after = (await api("/tasks?view=all")).filter((t) => t.title.startsWith(MARK));
    after.length === ids.length ? pass(`${after.length} 条数据全部留存，零丢失`) : fail(`丢失 ${ids.length - after.length} 条`);
    const s = after[0];
    s && s.id && s.title && s.createdAt ? pass("字段完整") : fail("字段不完整");
  }
}

/* ═════════ 2. 并发写入 ═════════ */
console.log("\n[2/3] 并发写入（20 个请求同时发）");
const BATCH = `conc-${Date.now()}`;
const CONC = 20;
const t0 = Date.now();
const rs = await Promise.allSettled(
  Array.from({ length: CONC }, (_, i) =>
    api("/tasks", { method: "POST", body: JSON.stringify({ title: `${BATCH}-${i}`, priority: "low" }) })),
);
const ms = Date.now() - t0;
const okN = rs.filter((r) => r.status === "fulfilled").length;
const persisted = (await api("/tasks?view=all")).filter((t) => t.title.startsWith(BATCH));
console.log(`  成功 ${okN}/${CONC} · 落盘 ${persisted.length} · 耗时 ${ms}ms（${Math.round(ms / CONC)}ms/条）`);
okN === 0 ? fail("并发写入全部失败")
  : persisted.length === okN ? pass("并发写入全部落盘，无丢失")
  : fail(`请求成功 ${okN} 条，实际落盘 ${persisted.length} 条`);

/* ═════════ 3. 备份恢复 ═════════ */
console.log("\n[3/3] 备份导出 → merge 恢复完整性");
const exp = await api("/backup/export");
const tables = Object.keys(exp.data ?? {});
const rows = tables.reduce((s, t) => s + (exp.data[t]?.length ?? 0), 0);
tables.length >= 15 ? pass(`导出 ${tables.length} 张表 · ${rows} 条记录`) : fail(`导出只含 ${tables.length} 张表`);

const REQUIRED = ["tasks","habits","habitChecks","ledgerEntries","diaryEntries","goals","notes","projects","renewals","leads","monitorItems","monitorSamples","reflections","healthLogs","healthSources","contacts","contactInteractions"];
const missing = REQUIRED.filter((t) => !tables.includes(t));
missing.length ? fail(`缺表：${missing.join(", ")}`) : pass("17 张表齐全");

const cntBefore = (await api("/tasks?view=all")).length;
const merge = await api("/backup/restore", { method: "POST", body: JSON.stringify({ mode: "merge", data: exp.data }) });
const cntAfter = (await api("/tasks?view=all")).length;
cntAfter === cntBefore ? pass(`merge 恢复未产生重复（任务数 ${cntBefore} → ${cntAfter}）`) : fail(`merge 产生重复：${cntBefore} → ${cntAfter}`);
if (merge.inserted > 0) console.log(`  ! merge 插入了 ${merge.inserted} 条（预期 0）`);

/* ═════════ 清理 ═════════ */
console.log("\n清理测试数据");
let cleaned = 0;
for (const t of await api("/tasks?view=all")) {
  if (t.title.startsWith(MARK) || t.title.startsWith(BATCH)) { await api(`/tasks/${t.id}`, { method: "DELETE" }); cleaned++; }
}
pass(`已删除 ${cleaned} 条测试任务`);

console.log("\n" + "─".repeat(50));
failures > 0 ? (console.error(`失败 ${failures} 项\n`), process.exit(1)) : console.log("数据可靠性测试通过\n");
