import { Drawer } from "antd";
import { SideNav } from "./SideNav";

/**
 * 窄屏导航抽屉（<1024 时替代常驻侧栏）。
 *
 * 单独成模块并按需加载：antd 的 Drawer 只在窄屏才用得到，
 * 不该让它出现在首屏入口的依赖里。
 */
export function MobileNav({
  open,
  onClose,
  current,
  onNavigate,
  onSearch,
  onPrefetch,
}: {
  open: boolean;
  onClose: () => void;
  current: string;
  onNavigate: (key: string) => void;
  onSearch: () => void;
  onPrefetch: (key: string) => void;
}) {
  return (
    <Drawer
      className="side-drawer"
      placement="left"
      width={228}
      open={open}
      onClose={onClose}
      styles={{ body: { padding: 0 } }}
    >
      <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
        <SideNav current={current} onNavigate={onNavigate} onSearch={onSearch} onPrefetch={onPrefetch} />
      </div>
    </Drawer>
  );
}
