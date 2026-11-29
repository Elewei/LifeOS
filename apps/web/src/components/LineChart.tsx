/** 手绘 SVG 折线图：面积填充 + 可选目标线，随容器宽度伸缩（viewBox） */
export interface ChartPoint {
  value: number;
  takenAt: string | Date;
}

export function LineChart({
  points,
  target,
  color = "#10b981",
  height = 220,
  formatValue = (v: number) => String(Math.round(v * 100) / 100),
}: {
  points: ChartPoint[];
  target?: number | null;
  color?: string;
  height?: number;
  formatValue?: (v: number) => string;
}) {
  const W = 600;
  const H = height;
  const PAD_T = 14;
  const PAD_B = 22;
  const PAD_X = 8;

  if (points.length === 0) {
    return (
      <div className="flex h-40 items-center justify-center text-[13px] text-neutral-400">
        暂无数据点
      </div>
    );
  }

  const values = points.map((p) => p.value);
  const candidates = target != null ? [...values, target] : values;
  let min = Math.min(...candidates);
  let max = Math.max(...candidates);
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const pad = (max - min) * 0.12;
  min -= pad;
  max += pad;

  const x = (i: number) => PAD_X + (i / Math.max(1, points.length - 1)) * (W - PAD_X * 2);
  const y = (v: number) => PAD_T + (1 - (v - min) / (max - min)) * (H - PAD_T - PAD_B);

  const line = points.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");
  const area = `${line} L${x(points.length - 1).toFixed(1)},${H - PAD_B} L${PAD_X},${H - PAD_B} Z`;
  const last = points[points.length - 1] as ChartPoint;
  const gradId = `lc-grad-${color.replace("#", "")}`;

  // 目标线 y
  const targetY = target != null ? y(target) : null;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height }} role="img" aria-label="走势图">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.22" />
          <stop offset="100%" stopColor={color} stopOpacity="0.02" />
        </linearGradient>
      </defs>

      {/* 目标线 */}
      {targetY != null && (
        <g>
          <line x1={PAD_X} x2={W - PAD_X} y1={targetY} y2={targetY} stroke="#f59e0b" strokeWidth="1.5" strokeDasharray="5 4" opacity="0.75" />
          <text x={W - PAD_X - 2} y={targetY - 5} textAnchor="end" fontSize="11" fill="#f59e0b">
            目标 {formatValue(target as number)}
          </text>
        </g>
      )}

      <path d={area} fill={`url(#${gradId})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />

      {/* 末点 */}
      <circle cx={x(points.length - 1)} cy={y(last.value)} r="4.5" fill={color} />
      <circle cx={x(points.length - 1)} cy={y(last.value)} r="8" fill={color} opacity="0.2" />
      <text
        x={x(points.length - 1) - 6}
        y={y(last.value) - 10}
        textAnchor="end"
        fontSize="12"
        fontWeight="600"
        fill="currentColor"
        className="tabular-nums"
      >
        {formatValue(last.value)}
      </text>

      {/* 首末时间 */}
      <text x={PAD_X} y={H - 6} fontSize="11" fill="rgba(16,24,40,0.45)" className="dark:text-neutral-400">
        {new Date(points[0]!.takenAt).toLocaleDateString("zh-CN", { month: "numeric", day: "numeric" })}
      </text>
      <text x={W - PAD_X} y={H - 6} textAnchor="end" fontSize="11" fill="rgba(16,24,40,0.45)">
        {new Date(last.takenAt).toLocaleDateString("zh-CN", { month: "numeric", day: "numeric" })}
      </text>
    </svg>
  );
}

/** 迷你 sparkline（监控卡片用，无坐标文字） */
export function Sparkline({ points, target, color = "#10b981", height = 44 }: { points: ChartPoint[]; target?: number | null; color?: string; height?: number }) {
  const W = 240;
  const H = height;
  if (points.length < 2) {
    return <div style={{ height }} className="w-full rounded-lg bg-black/[0.03] dark:bg-white/[0.05]" />;
  }
  const values = target != null ? [...points.map((p) => p.value), target] : points.map((p) => p.value);
  let min = Math.min(...values);
  let max = Math.max(...values);
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const x = (i: number) => (i / (points.length - 1)) * W;
  const y = (v: number) => 3 + (1 - (v - min) / (max - min)) * (H - 6);
  const line = points.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height }} aria-hidden>
      {target != null && (
        <line x1="0" x2={W} y1={y(target)} y2={y(target)} stroke="#f59e0b" strokeWidth="1" strokeDasharray="4 3" opacity="0.6" />
      )}
      <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
