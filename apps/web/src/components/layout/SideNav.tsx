import { useEffect, useState } from "react";
import { NAV_MODULES, ROUTE_MODULE, TODAY_ITEM } from "./nav-config";
import { Logo } from "./Logo";

const STORAGE_KEY = "lifeos.nav.collapsed";

/** 读取折叠状态：默认全部展开 */
function loadCollapsed(): Set<string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw) as unknown;
    return Array.isArray(arr) ? new Set(arr.filter((x): x is string => typeof x === "string")) : new Set();
  } catch {
    return new Set();
  }
}

/**
 * 侧栏：品牌 + 检索 + 两级导航 + 状态行
 *
 * 一级模块可折叠，折叠状态存 localStorage。当前路由所在模块始终展开，
 * 避免折叠后找不到当前页面。
 *
 * 桌面端常驻，窄屏（<1024）放进抽屉复用同一份内容。
 */
export function SideNav({
  current,
  onNavigate,
  onSearch,
  counts,
}: {
  current: string;
  onNavigate: (key: string) => void;
  onSearch: () => void;
  /** 路由 → 计数，真实数据由外部传入 */
  counts?: Record<string, string>;
}) {
  const [collapsed, setCollapsed] = useState<Set<string>>(loadCollapsed);

  // 当前路由所在模块：始终展开
  const activeModule = ROUTE_MODULE[current];

  useEffect(() => {
    if (!activeModule) return;
    setCollapsed((prev) => {
      if (!prev.has(activeModule)) return prev;
      const next = new Set(prev);
      next.delete(activeModule);
      return next;
    });
  }, [activeModule]);

  const toggle = (id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify([...next]));
      } catch {
        // 隐私模式下写不进去，忽略
      }
      return next;
    });
  };

  return (
    <>
      <div className="side-brand">
        <div className="row">
          <Logo size={28} />
          <div className="side-name">LIFE·OS</div>
        </div>
        <div className="side-sub">PERSONAL TERMINAL</div>
      </div>

      <button type="button" className="side-search" onClick={onSearch}>
        <span>&gt;_</span>
        <span>检索</span>
        <kbd>⌘K</kbd>
      </button>

      <nav className="side-nav">
        {/* 独立入口：最高频，不参与折叠 */}
        <button
          type="button"
          className={`nav-item nav-item--solo ${current === TODAY_ITEM.key ? "on" : ""}`}
          aria-current={current === TODAY_ITEM.key ? "page" : undefined}
          onClick={() => onNavigate(TODAY_ITEM.key)}
        >
          {TODAY_ITEM.icon}
          {TODAY_ITEM.label}
          {counts?.[TODAY_ITEM.key] && <span className="cd">{counts[TODAY_ITEM.key]}</span>}
        </button>

        {NAV_MODULES.map((m) => {
          const isCollapsed = collapsed.has(m.id);
          const hasActive = m.items.some((it) => it.key === current);
          return (
            <div key={m.id} className={`nav-mod ${isCollapsed ? "is-collapsed" : ""}`}>
              <button
                type="button"
                className={`nav-mod-head ${hasActive ? "has-active" : ""}`}
                aria-expanded={!isCollapsed}
                onClick={() => toggle(m.id)}
              >
                {m.icon}
                <span className="nav-mod-label">{m.label}</span>
                <span className="nav-mod-en">{m.en}</span>
                <span className="nav-mod-cnt">{m.items.length}</span>
                <span className="nav-mod-arrow" aria-hidden="true">
                  ▾
                </span>
              </button>

              {!isCollapsed && (
                <div className="nav-mod-body">
                  {m.items.map((it) => (
                    <button
                      key={it.key}
                      type="button"
                      className={`nav-item nav-item--sub ${current === it.key ? "on" : ""}`}
                      aria-current={current === it.key ? "page" : undefined}
                      onClick={() => onNavigate(it.key)}
                    >
                      {it.icon}
                      {it.label}
                      {(counts?.[it.key] ?? it.count) && <span className="cd">{counts?.[it.key] ?? it.count}</span>}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      <div className="side-foot">
        <i className="pulse-dot" />
        LOCAL · SQLite · 17 表
      </div>
    </>
  );
}
