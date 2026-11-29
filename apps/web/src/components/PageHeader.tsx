import type { ReactNode } from "react";
import { Typography } from "antd";

/** 页头：标题 + 描述 + 右侧操作区 */
export function PageHeader({
  title,
  description,
  extra,
}: {
  title: string;
  description?: string;
  extra?: ReactNode;
}) {
  return (
    <div className="page-header">
      <div>
        <Typography.Title level={4} style={{ marginBottom: 2 }}>
          {title}
        </Typography.Title>
        {description && (
          <Typography.Text type="secondary" className="text-[13px]">
            {description}
          </Typography.Text>
        )}
      </div>
      <div className="flex items-center gap-2">{extra}</div>
    </div>
  );
}
