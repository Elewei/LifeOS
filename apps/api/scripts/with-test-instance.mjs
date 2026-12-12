/**
 * 在"一次性实例"上跑测试脚本。
 *
 * 测试会写数据、改设置（备份目录、本周复盘、某天的健康记录），可靠性测试还会
 * kill -9 API 进程 —— 这些都不能落在日常开发实例（8100）和它的真实数据库上。
 *
 * 这个 runner 做四件事：
 *   1. 把当前数据库复制到临时目录
 *   2. 用副本在 8199 起一个 API（被杀掉会自动拉起，供中断测试用）
 *   3. 依次跑指定的脚本，把副本实例的地址传给它们
 *   4. 关掉实例、删除副本
 *
 *   node scripts/with-test-instance.mjs test-functional.mjs [more scripts…]
 *
 * 环境变量：
 *   LIFEOS_TEST_DB   指定要复制的数据库（默认 prisma/dev.db）
 *   LIFEOS_TEST_PORT 实例端口（默认 8199）
 *
 * 需要先有构建产物：保持 `pnpm dev` 在跑，或先执行一次 `pnpm build`。
 */
import { execFileSync, spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const apiRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const scripts = process.argv.slice(2);
if (!scripts.length) {
  console.error("用法：node scripts/with-test-instance.mjs <script.mjs> [more scripts…]");
  process.exit(2);
}
const entry = resolve(apiRoot, "dist/main.js");
if (!existsSync(entry)) {
  console.error("找不到 dist/main.js：请先 pnpm build，或保持 pnpm dev 在跑。");
  process.exit(2);
}

const port = Number(process.env.LIFEOS_TEST_PORT ?? 8199);
const base = `http://localhost:${port}/api`;
const srcDb = resolve(apiRoot, process.env.LIFEOS_TEST_DB ?? "prisma/dev.db");
if (!existsSync(srcDb)) {
  console.error(`找不到数据库：${srcDb}`);
  process.exit(2);
}

const workDir = resolve(tmpdir(), `lifeos-test-${process.pid}`);
mkdirSync(workDir, { recursive: true });
const dbCopy = resolve(workDir, "test.db");
copyFileSync(srcDb, dbCopy);
// 副本跟上代码里的迁移。不改日常库。
execFileSync("pnpm", ["exec", "prisma", "migrate", "deploy"], {
  cwd: apiRoot,
  env: { ...process.env, DATABASE_URL: `file:${dbCopy}` },
  stdio: "inherit",
});

let child = null;
let stopping = false;

function start() {
  child = spawn(process.execPath, [entry], {
    cwd: apiRoot,
    env: { ...process.env, DATABASE_URL: `file:${dbCopy}`, PORT: String(port), LIFEOS_SERVE_WEB: "0" },
    stdio: "ignore",
  });
  // 可靠性测试会 kill -9 它；没在收尾就自动拉起
  child.on("exit", () => {
    if (stopping) return;
    setTimeout(start, 300);
  });
}

async function waitUp(timeoutMs = 15000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    try {
      const r = await fetch(`${base}/overview/today`, { headers: { connection: "close" } });
      if (r.ok) return;
    } catch {
      /* 还没起来 */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`实例没能在 ${timeoutMs}ms 内就绪（${base}）`);
}

function run(script) {
  return new Promise((res) => {
    const p = spawn(process.execPath, [resolve(apiRoot, "scripts", script), base], { cwd: apiRoot, stdio: "inherit" });
    p.on("exit", (code) => res(code ?? 1));
  });
}

start();
const codes = [];
try {
  await waitUp();
  console.log(`一次性实例已就绪：${base}\n数据库副本：${dbCopy}\n`);
  for (const s of scripts) codes.push(await run(s));
} finally {
  stopping = true;
  child?.kill();
  // 给实例一点时间释放文件句柄再删副本
  await new Promise((r) => setTimeout(r, 400));
  rmSync(workDir, { recursive: true, force: true });
}

console.log("\n" + "─".repeat(50));
codes.forEach((c, i) => console.log(`${scripts[i]}：${c === 0 ? "通过" : `退出码 ${c}`}`));
process.exit(codes.every((c) => c === 0) ? 0 : 1);
