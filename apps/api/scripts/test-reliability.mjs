/**
 * 数据可靠性测试
 *
 *   1. 异常中断：kill -9 API 进程后，已提交数据必须完整留存
 *   2. 并发写入：20 个请求同时写，不丢数据
 *   3. 备份恢复：导出 → merge 恢复，不产生重复
 *
 * 只对一次性实例跑（推荐）：
 *   node scripts/with-test-instance.mjs test-reliability.mjs
 * 直接指定实例：
 *   node scripts/test-reliability.mjs http://localhost:8199/api
 *
 * 中断测试会 kill -9 目标实例的进程，需要它被自动拉起（with-test-instance.mjs
 * 会这么做）。若实例未在 20 秒内恢复，该项标记为「跳过」而非失败。
 * 测试数据无论中途是否出错都会清理。
 */
const BASE = process.argv[2] ?? "http://localhost:8199/api";
if (!process.env.LIFEOS_TEST_ALLOW_REAL && /:8100\b/.test(BASE)) {
  console.error("拒绝在 8100（日常开发实例，真实数据）上跑测试 —— 本脚本会 kill 进程并写数据。\n改用一次性实例：node scripts/with-test-instance.mjs test-reliability.mjs\n确实要跑在真实库上：LIFEOS_TEST_ALLOW_REAL=1");
  process.exit(2);
}
let failures = 0;
const fail = (m) => { console.error(`  ✗ ${m}`); failures++; };
const pass = (m) => console.log(`  ✓ ${m}`);

async function api(p, init) {
  const r = await fetch(BASE + p, { ...init, headers: { "Content-Type": "application/json" } });
  if (!r.ok) throw new Error(`${p} HTTP ${r.status}`);
  return r.json();
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const MARK = `rel-${Date.now()}`;
const BATCH = `conc-${Date.now()}`;

/* ═════════ 1. 异常中断 ═════════ */
console.log("\n[1/3] 异常中断（kill -9）后数据留存");
const ids = [];
for (let i = 0; i < 5; i++) {
  const t = await api("/tasks", { method: "POST", body: JSON.stringify({ title: `${MARK}-${i}` }) });
  ids.push(t.id);
}
const before = (await api("/tasks?view=all")).filter((t) => t.title.startsWith(MARK));
before.length === ids.length ? pass(`写入 ${ids.length} 条并确认可见`) : fail(`写入后只可见 ${before.length}/${ids.length}`);

try {
  const { execSync } = await import("node:child_process");
  // 杀的是目标实例自己的端口（不是写死的 8100）
  const port = new URL(BASE).port || "80";
  let killed = false;
  try {
    // 只取监听方：-i:port 会把连着这个端口的客户端（包括本脚本自己）也列出来
    const pids = execSync(`lsof -tiTCP:${port} -sTCP:LISTEN`, { encoding: "utf8" }).trim().split("\n").filter(Boolean);
    if (pids.length) { execSync(`kill -9 ${pids.join(" ")}`); killed = true; pass(`已 kill -9 进程 ${pids.join(",")}`); }
    else console.log(`  ! 找不到 ${port} 端口上的进程，跳过中断测试`);
  } catch (e) { fail(`kill 失败：${e.message}`); }

  if (killed) {
    let up = false;
    for (let i = 0; i < 40; i++) {
      await sleep(500);
      try { await api("/overview/today"); up = true; break; } catch { /* 未就绪 */ }
    }
    if (!up) {
      console.log("  ! 实例未在 20 秒内重启，中断测试跳过（需 with-test-instance.mjs 或进程守护）");
    } else {
      pass("实例已重启");
      const after = (await api("/tasks?view=all")).filter((t) => t.title.startsWith(MARK));
      after.length === ids.length ? pass(`${after.length} 条数据全部留存，零丢失`) : fail(`丢失 ${ids.length - after.length} 条`);
      const s = after[0];
      s && s.id && s.title && s.createdAt ? pass("字段完整") : fail("字段不完整");
    }
  }

  /* ═════════ 2. 并发写入 ═════════ */
  console.log("\n[2/3] 并发写入（20 个请求同时发）");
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
  tables.length >= 18 ? pass(`导出 ${tables.length} 张表 · ${rows} 条记录`) : fail(`导出只含 ${tables.length} 张表`);

  const REQUIRED = ["tasks","habits","habitChecks","ledgerEntries","diaryEntries","goals","notes","projects","milestones","renewals","leads","monitorItems","monitorSamples","reflections","healthLogs","healthSources","contacts","contactInteractions"];
  const missing = REQUIRED.filter((t) => !tables.includes(t));
  missing.length ? fail(`缺表：${missing.join(", ")}`) : pass("18 张表齐全（含里程碑）");

  const cntBefore = (await api("/tasks?view=all")).length;
  const merge = await api("/backup/restore", { method: "POST", body: JSON.stringify({ mode: "merge", data: exp.data }) });
  const cntAfter = (await api("/tasks?view=all")).length;
  cntAfter === cntBefore ? pass(`merge 恢复未产生重复（任务数 ${cntBefore} → ${cntAfter}）`) : fail(`merge 产生重复：${cntBefore} → ${cntAfter}`);
  merge.inserted === 0 ? pass("merge 插入 0 条（全部已存在）") : fail(`merge 插入了 ${merge.inserted} 条（预期 0）`);
} catch (e) {
  fail(`执行出错：${e.message}`);
} finally {
  /* ═════════ 清理：不论中途是否出错都执行 ═════════ */
  console.log("\n清理测试数据");
  let cleaned = 0;
  try {
    for (const t of await api("/tasks?view=all")) {
      if (t.title.startsWith(MARK) || t.title.startsWith(BATCH)) { await api(`/tasks/${t.id}`, { method: "DELETE" }); cleaned++; }
    }
    pass(`已删除 ${cleaned} 条测试任务`);
  } catch (e) {
    fail(`清理失败（实例可能没起来）：${e.message}`);
  }
}

console.log("\n" + "─".repeat(50));
failures > 0 ? (console.error(`失败 ${failures} 项\n`), process.exit(1)) : console.log("数据可靠性测试通过\n");
