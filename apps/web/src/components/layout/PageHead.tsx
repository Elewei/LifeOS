import type { ReactNode } from "react";

/**
 * 页头：眉标 + 标题 + 描述 + 右侧操作区
 * 桌面端横排，窄屏自动堆叠（见 styles/layout.css 的 .page-head）。
 */
export function PageHead({
  eyebrow,
  title,
  desc,
  actions,
}: {
  eyebrow?: string;
  title: string;
  desc?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="page-head">
      <div>
        {eyebrow && <div className="page-eyebrow">{eyebrow}</div>}
        <h1 className="page-title">
          {title}
          {desc && <em>{desc}</em>}
        </h1>
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}
