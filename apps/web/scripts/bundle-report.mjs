/**
 * 构建产物报告：首屏（入口 index.html）必须下载的 JS/CSS 总量。
 * 读 dist/.vite/manifest.json，沿"静态导入"求传递闭包 —— 这部分不走懒加载，
 * 浏览器渲染第一帧之前必须全部下载并执行。
 *
 * 用法：node scripts/bundle-report.mjs
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { join, resolve } from "node:path";

const dist = resolve(process.cwd(), "dist");
const manifest = JSON.parse(readFileSync(join(dist, ".vite", "manifest.json"), "utf8"));

const entryKey = Object.keys(manifest).find((k) => manifest[k].isEntry);
if (!entryKey) throw new Error("manifest 里找不到入口");

/** 静态导入闭包 */
function staticClosure(key) {
  const seen = new Set();
  const walk = (k) => {
    if (seen.has(k)) return;
    seen.add(k);
    for (const dep of manifest[k].imports ?? []) walk(dep);
  };
  walk(key);
  return [...seen];
}

const eager = staticClosure(entryKey);
const sizeOf = (file) => {
  const buf = readFileSync(join(dist, file));
  return { raw: buf.length, gz: gzipSync(buf, { level: 9 }).length };
};
const kb = (n) => `${(n / 1024).toFixed(1)} KB`;

let jsRaw = 0;
let jsGz = 0;
let cssRaw = 0;
let cssGz = 0;
const eagerList = [];
for (const k of eager) {
  const chunk = manifest[k];
  for (const file of [chunk.file, ...(chunk.css ?? [])]) {
    const { raw, gz } = sizeOf(file);
    const isCss = file.endsWith(".css");
    if (isCss) {
      cssRaw += raw;
      cssGz += gz;
    } else {
      jsRaw += raw;
      jsGz += gz;
      eagerList.push({ file, raw, gz });
    }
  }
}

const totalRaw = readdirSync(join(dist, "assets")).reduce((s, f) => s + statSync(join(dist, "assets", f)).size, 0);

console.log("首屏必须下载（静态导入闭包）");
for (const c of eagerList.sort((a, b) => b.raw - a.raw)) {
  console.log(`  ${c.file.padEnd(36)} ${kb(c.raw).padStart(10)}  (gzip ${kb(c.gz)})`);
}
console.log(`  JS  合计 ${kb(jsRaw)}  (gzip ${kb(jsGz)})`);
console.log(`  CSS 合计 ${kb(cssRaw)}  (gzip ${kb(cssGz)})`);
console.log(`  首屏总计 ${kb(jsRaw + cssRaw)}  (gzip ${kb(jsGz + cssGz)})`);
console.log(`全部资源 ${kb(totalRaw)} —— 其余按需懒加载`);
