import type { ReactNode } from "react";

/** 统计卡：图标芯片 + 数值 + 标题，卡片体系的一部分 */
export function StatCard({
  icon,
  label,
  value,
  suffix,
  accent = "#10b981",
  onClick,
  extra,
}: {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  suffix?: string;
  accent?: string;
  onClick?: () => void;
  extra?: ReactNode;
}) {
  return (
    <div
      className={`card-modern card-hover flex items-center gap-3.5 px-5 py-4 ${onClick ? "cursor-pointer" : ""}`}
      onClick={onClick}
    >
      <span
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-lg"
        style={{ background: `${accent}1a`, color: accent }}
      >
        {icon}
      </span>
      <div className="min-w-0 flex-1 leading-tight">
        <div className="mb-1 text-xs text-neutral-500 dark:text-neutral-400">{label}</div>
        <div className="tabular-nums text-[22px] font-semibold tracking-tight">
          {value}
          {suffix && <span className="ml-0.5 text-sm font-normal text-neutral-400">{suffix}</span>}
        </div>
      </div>
      {extra}
    </div>
  );
}
