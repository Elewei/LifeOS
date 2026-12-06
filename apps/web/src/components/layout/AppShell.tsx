import { Suspense, useCallback, useEffect, useState } from "react";
import { Drawer } from "antd";
import { useQueryClient } from "@tanstack/react-query";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { SideNav, PREFETCH_ROUTES } from "./SideNav";
import { TopBar } from "./TopBar";
import { ROUTE_TITLES } from "./nav-config";
import { CommandPalette } from "../CommandPalette";
import { Topography } from "./Topography";
import { Loading } from "../ui";
import { api } from "../../lib/api";
import { useBreakpoint } from "../../hooks/useBreakpoint";
import { useTheme } from "../../hooks/useTheme";

/**
 * 应用外壳：侧栏 + 顶栏 + 内容区 + 状态条
 *
 * 响应式：
 *   ≥1024  侧栏常驻
 *   <1024  侧栏收进抽屉，顶栏出现汉堡按钮
 *
 * 全局能力：⌘K 命令面板、底层技术纹理、光标追光。
 */
export function AppShell() {
  const navigate = useNavigate();
  const location = useLocation();
  const bp = useBreakpoint();
  const { mode, toggle } = useTheme();
  const qc = useQueryClient();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);

  const current = `/${location.pathname.split("/")[1] ?? ""}`.replace(/\/+$/, "") || "/";
  const title = ROUTE_TITLES[current] ?? "LifeOS";

  // 窄屏切回宽屏时自动收起抽屉
  useEffect(() => {
    if (bp.up("md")) setNavOpen(false);
  }, [bp.up]);

  useEffect(() => {
    document.title = `${title} · LifeOS`;
  }, [title]);

  // ⌘K / Ctrl+K 唤起命令面板
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // 光标追光：只写 CSS 变量，不触发 React 重渲染
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const el = document.getElementById("fx-glow");
      if (!el) return;
      el.style.setProperty("--mx", `${e.clientX}px`);
      el.style.setProperty("--my", `${e.clientY}px`);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, []);

  const go = (key: string) => {
    setNavOpen(false);
    navigate(key);
  };

  /**
   * 悬停预取：把该页要用的数据提前塞进 React Query 缓存。
   * 点击时页面直接读缓存，切换从 44–139ms 降到接近即时。
   * prefetchQuery 对已缓存且未过期的 key 不会重复请求。
   */
  const prefetch = useCallback(
    (key: string) => {
      for (const { key: queryKey, url } of PREFETCH_ROUTES[key] ?? []) {
        void qc.prefetchQuery({ queryKey, queryFn: () => api.get(url), staleTime: 15_000 });
      }
    },
    [qc],
  );

  return (
    <>
      {/* 底层技术纹理：≤3 套，低对比，不拦截交互 */}
      <div className="fx-grid" />
      <Topography className="fx-topo" />
      <div className="fx-scanline" />
      <div className="fx-glow" id="fx-glow" />

      <div className="shell">
        {bp.up("md") ? (
          <aside className="side">
            <SideNav current={current} onNavigate={go} onSearch={() => setPaletteOpen(true)} onPrefetch={prefetch} />
          </aside>
        ) : (
          <Drawer
            className="side-drawer"
            placement="left"
            width={228}
            open={navOpen}
            onClose={() => setNavOpen(false)}
            styles={{ body: { padding: 0 } }}
          >
            <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
              <SideNav current={current} onNavigate={go} onSearch={() => setPaletteOpen(true)} onPrefetch={prefetch} />
            </div>
          </Drawer>
        )}

        <div className="main">
          <TopBar title={title} onMenu={() => setNavOpen(true)} theme={mode} onToggleTheme={toggle} />

          <main className="content" id="content">
            {/* key 随路由变化：切换页面时重播入场动效 */}
            <div key={location.pathname} className="view-enter">
              {/* 懒加载页面加载期间显示骨架，避免空白 */}
              <Suspense fallback={<Loading label="LOADING" />}>
                <Outlet />
              </Suspense>
            </div>
          </main>

          <footer className="statusbar">
            <span>LOCAL-FIRST</span>
            <span className="hide-xs">
              DB <b>dev.db</b> · 15 表
            </span>
            <span className="hide-sm">
              BACKUP <b>03:00 OK</b>
            </span>
            <span className="sp">⌘K 检索 · 单用户免登录</span>
          </footer>
        </div>
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </>
  );
}
