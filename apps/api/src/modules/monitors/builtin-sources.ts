/**
 * 内置信息源。监控项 source=builtin，fetchPath 存这里的 key。
 * 每天采一个数：汇率、黄金现价、4TB 机械盘的整盘人民币。
 * 硬盘先取美国最便宜的美元/TB，再乘 4TB 和当天美元汇率。
 */

export interface BuiltinSource {
  key: string;
  name: string;
  unit: string;
  emoji: string;
  /** price 到线说买入；level 只说有没有过你设的线 */
  voice: "price" | "level";
  /** 样本备注里留下的出处，方便以后对账 */
  credit: string;
}

export const BUILTIN_SOURCES: readonly BuiltinSource[] = [
  { key: "usd-cny", name: "美元兑人民币", unit: "元", emoji: "", voice: "level", credit: "Frankfurter · 1 美元合多少人民币" },
  { key: "gold-au9999", name: "黄金 Au99.99", unit: "元/克", emoji: "", voice: "price", credit: "上海黄金交易所" },
  { key: "hdd-4tb-usd-tb", name: "4TB 机械硬盘", unit: "元", emoji: "", voice: "price", credit: "HDDHunt × 当日汇率，整盘人民币" },
];

const BY_KEY = new Map(BUILTIN_SOURCES.map((s) => [s.key, s]));

export function builtinSource(key: string | null | undefined): BuiltinSource | undefined {
  if (!key) return undefined;
  return BY_KEY.get(key);
}

export function isBuiltinKey(key: string | null | undefined): key is string {
  return Boolean(key && BY_KEY.has(key));
}

/** 夜盘从 20:00 起算，使 20:00 < 02:30 < 15:30。delaystr 之后的点是尚未成交的占位。 */
export function sessionMinute(hm: string): number | null {
  const m = hm.match(/(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  const abs = h * 60 + min;
  return h >= 20 ? abs - 24 * 60 : abs;
}

/** 上金所 Au99.99 分时里，最后一个已经发生的价格（元/克）。 */
export function parseSgeLastPrice(payload: unknown): number {
  if (!payload || typeof payload !== "object") throw new Error("上金所没有返回行情");
  const obj = payload as Record<string, unknown>;
  const times = obj.times;
  const data = obj.data;
  if (!Array.isArray(times) || !Array.isArray(data)) throw new Error("上金所行情缺少分时");
  const delay = sessionMinute(typeof obj.delaystr === "string" ? obj.delaystr : "");
  if (delay == null) throw new Error("上金所行情没有更新时间");

  let last: number | null = null;
  const n = Math.min(times.length, data.length);
  for (let i = 0; i < n; i++) {
    const minute = sessionMinute(String(times[i]));
    if (minute == null || minute >= delay) continue;
    const price = typeof data[i] === "number" ? data[i] : Number(data[i]);
    if (!Number.isFinite(price) || price <= 0) continue;
    last = price;
  }
  if (last == null) throw new Error("上金所行情没有可用的最新价");
  return last;
}

/** Frankfurter latest：1 美元兑人民币。 */
export function parseUsdCny(payload: unknown): number {
  const rates = payload && typeof payload === "object" ? (payload as { rates?: { CNY?: unknown } }).rates : undefined;
  const n = typeof rates?.CNY === "number" ? rates.CNY : Number(rates?.CNY);
  if (!Number.isFinite(n) || n <= 0) throw new Error("汇率接口没有返回人民币价格");
  return n;
}

/** 4TB 整盘人民币：美元/TB × 4 × 美元兑人民币，保留两位。 */
export function cnyFor4tbDrive(usdPerTb: number, usdCny: number): number {
  return Math.round(usdPerTb * 4 * usdCny * 100) / 100;
}

/** HDDHunt 日频 JSONL 的最后一条里，4TB 档最便宜的美元/TB。 */
export function parseHdd4tbUsdPerTb(body: string): number {
  let last: number | null = null;
  for (const line of body.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    let row: unknown;
    try {
      row = JSON.parse(trimmed);
    } catch {
      continue;
    }
    if (!row || typeof row !== "object") continue;
    const tier = (row as { per_tier?: Record<string, unknown> }).per_tier?.["4"];
    const n = typeof tier === "number" ? tier : Number(tier);
    if (!Number.isFinite(n) || n <= 0) continue;
    last = n;
  }
  if (last == null) throw new Error("硬盘价格指数里没有 4TB 档");
  return last;
}

const FETCH_MS = 20_000;

async function getText(url: string, headers: Record<string, string>): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_MS);
  try {
    const res = await fetch(url, { headers, signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } catch (e) {
    if (e instanceof Error && e.name === "AbortError") throw new Error("信息源超时");
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchBuiltin(key: string): Promise<number> {
  const source = builtinSource(key);
  if (!source) throw new Error("没有这个内置信息源");

  if (key === "usd-cny") {
    const text = await getText("https://api.frankfurter.app/latest?from=USD&to=CNY", { Accept: "application/json" });
    return parseUsdCny(JSON.parse(text) as unknown);
  }

  if (key === "gold-au9999") {
    const text = await getText("https://www.sge.com.cn/graph/quotations?instid=Au99.99", {
      Accept: "application/json, text/javascript, */*; q=0.01",
      Referer: "https://www.sge.com.cn/",
      Origin: "https://www.sge.com.cn",
      "X-Requested-With": "XMLHttpRequest",
      "User-Agent": "LifeOS",
    });
    return parseSgeLastPrice(JSON.parse(text) as unknown);
  }

  if (key === "hdd-4tb-usd-tb") {
    const [text, fxText] = await Promise.all([
      getText(
        "https://raw.githubusercontent.com/AdamDudley/hddhunt-price-index/main/price-index-timeseries.jsonl",
        { Accept: "text/plain", "User-Agent": "LifeOS" },
      ),
      getText("https://api.frankfurter.app/latest?from=USD&to=CNY", { Accept: "application/json" }),
    ]);
    return cnyFor4tbDrive(parseHdd4tbUsdPerTb(text), parseUsdCny(JSON.parse(fxText) as unknown));
  }

  throw new Error("没有这个内置信息源");
}
