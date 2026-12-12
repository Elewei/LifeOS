/**
 * 手绘 SVG 折线图：面积填充 + 可选目标线，随容器宽度伸缩（viewBox）
 * 颜色全部走 CSS 变量：数据线用蓝（量值图表），目标线用黄（目标/阈值）。
 */
export interface ChartPoint {
  value: number;
  takenAt: string | Date;
}

const fmt = (v: number) => String(Math.round(v * 100) / 100);

export function LineChart({
  points,
  target,
  height = 220,
  formatValue = fmt,
}: {
  points: ChartPoint[];
  target?: number | null;
  height?: number;
  formatValue?: (v: number) => string;
}) {
  const W = 600;
  const H = height;
  const PAD_T = 16;
  const PAD_B = 22;
  const PAD_X = 8;

  if (points.length === 0) {
    return (
      <div
        style={{
          height,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: "var(--fs-base)",
          color: "var(--text-3)",
        }}
      >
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
  const targetY = target != null ? y(target) : null;
  const lastX = x(points.length - 1);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height }} role="img" aria-label="走势图">
      <defs>
        <linearGradient id="lc-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--blue)" stopOpacity="0.24" />
          <stop offset="100%" stopColor="var(--blue)" stopOpacity="0.02" />
        </linearGradient>
      </defs>

      {/* 水平参考线：低对比，不抢数据 */}
      {[0.25, 0.5, 0.75].map((r) => (
        <line
          key={r}
          x1={PAD_X}
          x2={W - PAD_X}
          y1={PAD_T + r * (H - PAD_T - PAD_B)}
          y2={PAD_T + r * (H - PAD_T - PAD_B)}
          stroke="var(--line)"
          strokeWidth="1"
        />
      ))}

      {/* 目标线：黄色（目标/阈值） */}
      {targetY != null && (
        <g>
          <line
            x1={PAD_X}
            x2={W - PAD_X}
            y1={targetY}
            y2={targetY}
            stroke="var(--yellow)"
            strokeWidth="1.2"
            strokeDasharray="5 4"
          />
          <text x={W - PAD_X - 2} y={targetY - 5} textAnchor="end" fontSize="10" fill="var(--yellow-ink)" fontFamily="var(--f-mono)">
            目标 {formatValue(target as number)}
          </text>
        </g>
      )}

      <path d={area} fill="url(#lc-grad)" />
      <path
        d={line}
        fill="none"
        stroke="var(--blue)"
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
        style={{ strokeDasharray: 2000, strokeDashoffset: 0, animation: "spark-draw 1.4s var(--ease)" }}
      />

      {/* 末点 */}
      <circle cx={lastX} cy={y(last.value)} r="3.5" fill="var(--blue)" />
      <circle cx={lastX} cy={y(last.value)} r="7" fill="var(--blue)" opacity="0.22" />
      <text
        x={lastX - 6}
        y={y(last.value) - 9}
        textAnchor="end"
        fontSize="11"
        fontWeight="600"
        fill="var(--text)"
        fontFamily="var(--f-mono)"
      >
        {formatValue(last.value)}
      </text>

      {/* 首末时间 */}
      <text x={PAD_X} y={H - 6} fontSize="10" fill="var(--text-3)" fontFamily="var(--f-mono)">
        {new Date(points[0]!.takenAt).toLocaleDateString("zh-CN", { month: "numeric", day: "numeric" })}
      </text>
      <text x={W - PAD_X} y={H - 6} textAnchor="end" fontSize="10" fill="var(--text-3)" fontFamily="var(--f-mono)">
        {new Date(last.takenAt).toLocaleDateString("zh-CN", { month: "numeric", day: "numeric" })}
      </text>
    </svg>
  );
}

/** 迷你 sparkline（监控卡片用，无坐标文字） */
export function Sparkline({
  points,
  target,
  height = 44,
  tone = "blue",
}: {
  points: ChartPoint[];
  target?: number | null;
  height?: number;
  tone?: "blue" | "yellow" | "orange";
}) {
  const W = 240;
  const H = height;
  if (points.length < 2) {
    return <div style={{ height, background: "var(--line)" }} />;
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
  const stroke = tone === "yellow" ? "var(--yellow)" : tone === "orange" ? "var(--orange)" : "var(--blue)";
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height }} aria-hidden="true">
      {target != null && (
        <line x1="0" x2={W} y1={y(target)} y2={y(target)} stroke="var(--yellow)" strokeWidth="1" strokeDasharray="4 3" opacity="0.7" />
      )}
      <path
        d={line}
        fill="none"
        stroke={stroke}
        strokeWidth="1.8"
        strokeLinejoin="round"
        strokeLinecap="round"
        style={{ strokeDasharray: 1200, strokeDashoffset: 0, animation: "spark-draw 1.2s var(--ease)" }}
      />
    </svg>
  );
}
