import { NAV_GROUPS } from "./nav-config";

/**
 * 侧栏内容：品牌 + 检索入口 + 导航分组 + 状态行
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
  return (
    <>
      <div className="side-brand">
        <div className="row">
          <div className="side-logo" />
          <div className="side-name">LIFE·OS</div>
        </div>
        <div className="side-sub">PERSONAL TERMINAL</div>
        {/* 草：品牌区的一抹绿，两个主题下都保留 */}
        <div className="side-grass">
          <span className="side-grass-emoji" role="img" aria-label="草">
            🌿
          </span>
          <span className="side-grass-note">这棵草还在，一直都在。</span>
        </div>
      </div>

      <button type="button" className="side-search" onClick={onSearch}>
        <span>&gt;_</span>
        <span>检索</span>
        <kbd>⌘K</kbd>
      </button>

      <nav className="side-nav">
        {NAV_GROUPS.map((g) => (
          <div key={g.label}>
            <div className="nav-group">{g.label}</div>
            {g.items.map((it) => (
              <button
                key={it.key}
                type="button"
                className={`nav-item ${current === it.key ? "on" : ""}`}
                aria-current={current === it.key ? "page" : undefined}
                onClick={() => onNavigate(it.key)}
              >
                {it.icon}
                {it.label}
                {(counts?.[it.key] ?? it.count) && <span className="cd">{counts?.[it.key] ?? it.count}</span>}
              </button>
            ))}
          </div>
        ))}
      </nav>

      <div className="side-foot">
        <i className="pulse-dot" />
        LOCAL · SQLite · 15 表
      </div>
    </>
  );
}