import { useEffect, useRef } from "react";

/**
 * 静态等高线背景
 *
 * simplex 噪声生成高度场，除以屏幕导数（陡度）使线宽在陡坡与平地上
 * 保持同一像素宽度。只渲染一次，无动画循环、不监听指针。
 *
 * 性能设计：
 *   - 逐像素计算放入常驻 Web Worker，主线程零阻塞（消除首屏/刷新长任务）
 *   - 高度场按 2 CSS px 步长采样 + 双线性插值（噪声波长 ≥ 74px，误差 < 0.1%，提速 ~10x）
 *   - Worker 内缓存高度场，深浅主题切换时直接复用、只重算着色
 *   - ImageData buffer 零拷贝 Transferable 回传
 *
 * 参数取舍（背景是纹理，不是主体）：
 *   lines=10        密度低于常见的 14，避免线条挤压文字
 *   major=7         每 7 条线才有一条加重，黄色线只有 2 条，不抢眼
 *   intensity=0.7   整体压淡但保持纹理存在感，前景文字对比度优先
 */

/* ───────── 颜色解析 ───────── */
function parseColor(css: string): [number, number, number] {
  const m = css.match(/rgba?\(([^)]+)\)/);
  if (m) {
    const p = m[1]!.split(",").map((s) => parseFloat(s.trim()));
    return [p[0] ?? 0, p[1] ?? 0, p[2] ?? 0];
  }
  const h = css.replace("#", "");
  const hex = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
}

const cssVar = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/* ───────── Web Worker 源码（内联 Blob，dev/prod 零额外配置） ───────── */
const WORKER_SOURCE = `
const F2 = 0.5 * (Math.sqrt(3) - 1);
const G2 = (3 - Math.sqrt(3)) / 6;
const GRAD = [
  [1, 1], [-1, 1], [1, -1], [-1, -1],
  [1, 0], [-1, 0], [0, 1], [0, -1],
];
const perm = new Uint8Array(512);
(function seedPerm(s) {
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  let t = s;
  for (let i = 255; i > 0; i--) {
    t = (t * 1664525 + 1013904223) >>> 0;
    const j = t % (i + 1);
    const tmp = p[i];
    p[i] = p[j];
    p[j] = tmp;
  }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
})(7);

function noise2(x, y) {
  const s = (x + y) * F2;
  const i = Math.floor(x + s);
  const j = Math.floor(y + s);
  const t = (i + j) * G2;
  const x0 = x - (i - t);
  const y0 = y - (j - t);
  const i1 = x0 > y0 ? 1 : 0;
  const j1 = x0 > y0 ? 0 : 1;
  const x1 = x0 - i1 + G2;
  const y1 = y0 - j1 + G2;
  const x2 = x0 - 1 + 2 * G2;
  const y2 = y0 - 1 + 2 * G2;
  const ii = i & 255;
  const jj = j & 255;
  let n = 0;
  let t0 = 0.5 - x0 * x0 - y0 * y0;
  if (t0 > 0) {
    const g = GRAD[perm[ii + perm[jj]] & 7];
    t0 *= t0;
    n += t0 * t0 * (g[0] * x0 + g[1] * y0);
  }
  let t1 = 0.5 - x1 * x1 - y1 * y1;
  if (t1 > 0) {
    const g = GRAD[perm[ii + i1 + perm[jj + j1]] & 7];
    t1 *= t1;
    n += t1 * t1 * (g[0] * x1 + g[1] * y1);
  }
  let t2 = 0.5 - x2 * x2 - y2 * y2;
  if (t2 > 0) {
    const g = GRAD[perm[ii + 1 + perm[jj + 1]] & 7];
    t2 *= t2;
    n += t2 * t2 * (g[0] * x2 + g[1] * y2);
  }
  return 70 * n;
}

let cachedKey = "";
let cachedHF = null;

function buildHeightField(W, H, dpr, warp, detail, scale) {
  const key = W + "x" + H + ":" + dpr + ":" + warp + ":" + detail + ":" + scale;
  if (cachedKey === key && cachedHF) return cachedHF;

  const heightAt = (x, y) => {
    let wx = x;
    let wy = y;
    if (warp > 0) {
      wx += warp * 0.55 * noise2(x * 0.7 + 11.3, y * 0.7 + 4.7);
      wy += warp * 0.55 * noise2(x * 0.7 - 7.1, y * 0.7 + 19.2);
    }
    let h = noise2(wx, wy);
    if (detail > 0) {
      h += detail * 0.5 * noise2(wx * 2.1 + 3.3, wy * 2.1 - 8.8);
      h += detail * 0.25 * noise2(wx * 4.3 - 5.5, wy * 4.3 + 2.2);
    }
    return h;
  };

  const unit = 320 / scale;
  const invScale = 1 / (dpr * unit);
  const step = Math.max(2, Math.round(2 * dpr));
  const gw = Math.ceil((W - 1) / step) + 1;
  const gh = Math.ceil((H - 1) / step) + 1;
  const G = new Float32Array(gw * gh);

  for (let gy = 0; gy < gh; gy++) {
    const ny = gy * step * invScale;
    const grow = gy * gw;
    for (let gx = 0; gx < gw; gx++) {
      G[grow + gx] = heightAt(gx * step * invScale, ny);
    }
  }

  const HF = new Float32Array(W * H);
  const invStep = 1 / step;
  for (let y = 0; y < H; y++) {
    const gy = (y / step) | 0;
    const fy = (y - gy * step) * invStep;
    const g0 = gy * gw;
    const g1 = (gy + 1 < gh ? gy + 1 : gy) * gw;
    const row = y * W;
    for (let x = 0; x < W; x++) {
      const gx = (x / step) | 0;
      const fx = (x - gx * step) * invStep;
      const gx1 = gx + 1 < gw ? gx + 1 : gx;
      const v00 = G[g0 + gx];
      const v10 = G[g0 + gx1];
      const v01 = G[g1 + gx];
      const v11 = G[g1 + gx1];
      const a = v00 + (v10 - v00) * fx;
      const b = v01 + (v11 - v01) * fx;
      HF[row + x] = a + (b - a) * fy;
    }
  }

  cachedKey = key;
  cachedHF = HF;
  return HF;
}

self.onmessage = (ev) => {
  const {
    reqId, W, H, dpr,
    lines, major, lineWidth, warp, detail, fill, scale, intensity,
    lineRGB, accentRGB, bgRGB,
  } = ev.data;

  const HF = buildHeightField(W, H, dpr, warp, detail, scale);
  const d = new Uint8ClampedArray(W * H * 4);
  const L = lines;
  const lw = lineWidth * dpr;
  const bg0 = bgRGB[0], bg1 = bgRGB[1], bg2 = bgRGB[2];
  const dl0 = lineRGB[0] - bg0, dl1 = lineRGB[1] - bg1, dl2 = lineRGB[2] - bg2;
  const da0 = accentRGB[0] - bg0, da1 = accentRGB[1] - bg1, da2 = accentRGB[2] - bg2;

  for (let y = 0; y < H; y++) {
    const row = y * W;
    const hasNextY = y + 1 < H;
    for (let x = 0; x < W; x++) {
      const i = row + x;
      const v = HF[i];
      const dx = x + 1 < W ? HF[i + 1] - v : 0;
      const dy = hasNextY ? HF[i + W] - v : 0;
      const steep = Math.sqrt(dx * dx + dy * dy) * L;

      const lv = (v * 0.5 + 0.5) * L;
      const fl = Math.floor(lv);
      const fr = lv - fl;
      const dist = fr < 0.5 ? fr : 1 - fr;

      const isMajor = fl % major === 0;
      const w = isMajor ? lw * 1.7 : lw;
      let a = steep > 1e-6 ? 1 - dist / (w * steep) : 0;
      if (a < 0) a = 0;
      else if (a > 1) a = 1;

      const tint = (lv / L) * fill * 0.16;
      let k = (isMajor ? 0.26 : 0.17) * intensity * a + tint * 0.5 * intensity;
      if (k > 1) k = 1;

      const o = i * 4;
      if (isMajor) {
        d[o] = bg0 + da0 * k;
        d[o + 1] = bg1 + da1 * k;
        d[o + 2] = bg2 + da2 * k;
      } else {
        d[o] = bg0 + dl0 * k;
        d[o + 1] = bg1 + dl1 * k;
        d[o + 2] = bg2 + dl2 * k;
      }
      d[o + 3] = 255;
    }
  }

  self.postMessage({ reqId, W, H, buffer: d.buffer }, [d.buffer]);
};
`;

let sharedWorker: Worker | null = null;
function getWorker(): Worker | null {
  if (typeof Worker === "undefined") return null;
  if (!sharedWorker) {
    const blob = new Blob([WORKER_SOURCE], { type: "application/javascript" });
    const url = URL.createObjectURL(blob);
    sharedWorker = new Worker(url);
    URL.revokeObjectURL(url);
  }
  return sharedWorker;
}

let globalReqSeq = 0;

export interface TopographyProps {
  /** 等高线层数（4–32）。越少越稀疏 */
  lines?: number;
  /** 每几条线加重一条。越大黄色线越少 */
  major?: number;
  /** 线宽（CSS 像素）。加重线为 1.7 倍 */
  lineWidth?: number;
  /** 域扭曲强度（0–1），让线条产生褶皱 */
  warp?: number;
  /** 地面粗糙度（0–1）。0 最干净 */
  detail?: number;
  /** 地面淡染强度（0–1） */
  fill?: number;
  /** 地形密度。越大山越小越密 */
  scale?: number;
  /** 整体强度。背景纹理建议 ≤ 0.5 */
  intensity?: number;
  className?: string;
}

export function Topography({
  lines = 10,
  major = 7,
  lineWidth = 1,
  warp = 0.3,
  detail = 0.1,
  fill = 0.15,
  scale = 1,
  intensity = 0.7,
  className,
}: TopographyProps) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;

    const worker = getWorker();
    let activeReqId = 0;
    let rafId = 0;

    const onMessage = (ev: MessageEvent<{ reqId: number; W: number; H: number; buffer: ArrayBuffer }>) => {
      const { reqId, W, H, buffer } = ev.data;
      if (reqId !== activeReqId) return;
      if (cv.width !== W) cv.width = W;
      if (cv.height !== H) cv.height = H;
      const ctx = cv.getContext("2d");
      if (!ctx) return;
      ctx.putImageData(new ImageData(new Uint8ClampedArray(buffer), W, H), 0, 0);
    };

    worker?.addEventListener("message", onMessage);

    const scheduleDraw = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const W = Math.round(cv.clientWidth * dpr);
        const H = Math.round(cv.clientHeight * dpr);
        if (W === 0 || H === 0 || !worker) return;

        const reqId = ++globalReqSeq;
        activeReqId = reqId;

        worker.postMessage({
          reqId,
          W,
          H,
          dpr,
          lines,
          major,
          lineWidth,
          warp,
          detail,
          fill,
          scale,
          intensity,
          lineRGB: parseColor(cssVar("--topo-line")),
          accentRGB: parseColor(cssVar("--topo-accent")),
          bgRGB: parseColor(cssVar("--bg")),
        });
      });
    };

    scheduleDraw();

    // 主题切换时重绘（Worker 内高度场已缓存，仅重算着色）
    const mo = new MutationObserver(scheduleDraw);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    // 尺寸变化防抖重绘
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onResize = () => {
      clearTimeout(timer);
      timer = setTimeout(scheduleDraw, 200);
    };
    window.addEventListener("resize", onResize);

    return () => {
      activeReqId = -1;
      cancelAnimationFrame(rafId);
      worker?.removeEventListener("message", onMessage);
      mo.disconnect();
      clearTimeout(timer);
      window.removeEventListener("resize", onResize);
    };
  }, [lines, major, lineWidth, warp, detail, fill, scale, intensity]);

  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
