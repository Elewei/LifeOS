/**
 * LifeOS 复合标识
 *
 * 切角方形被十字缝分成四个不等大模块：竖缝偏左、横缝偏上。
 * 四个模块直接用 path 绘制，不依赖 SVG mask —— mask 在小尺寸与
 * data URI 场景下兼容性不稳。
 *
 * 配色走 CSS 变量（--logo-body / --logo-accent），由 tokens.css 按主题切换：
 *   深色：四块全黄
 *   浅色：墨色主结构 + 右下黄模块（柠檬黄在浅底上对比度仅 1.4:1）
 *
 * 与 public/favicon.svg、public/favicon-light.svg 是同一套 path，
 * 改动时三处需同步。
 */
export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg
      className="side-logo-svg"
      viewBox="0 0 32 32"
      width={size}
      height={size}
      role="img"
      aria-label="LifeOS"
    >
      <g fill="var(--logo-body)">
        <path d="M0 0H13V17H0Z" />
        <path d="M16 0H23L32 9V17H16Z" />
        <path d="M0 20H13V32H9L0 23Z" />
      </g>
      {/* 右下模块：品牌锚点，深浅两版都保持黄色 */}
      <path d="M16 20H32V32H16Z" fill="var(--logo-accent)" />
    </svg>
  );
}
