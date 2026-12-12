import { theme as antdTheme, type ThemeConfig } from "antd";

/**
 * AntD 主题：把 AntD 组件的视觉拉齐到终末地风格，支持深 / 浅两套。
 *
 * AntD 在本项目里只负责行为层 —— 表单校验、Select 键盘交互、DatePicker、
 * Modal/Drawer 的焦点管理与无障碍。视觉一律由 token 与 styles/components.css
 * 接管：直角、细线、无阴影。
 *
 * 色值必须与 styles/tokens.css 保持一致（两处是独立系统，无法共用 CSS 变量）。
 * 颜色语义：
 *   colorPrimary  → 黄（系统行动 / 选中）
 *   colorInfo     → 蓝（量值与流程）
 *   colorSuccess  → 绿（确认）
 *   colorWarning  → 橙（提醒 / 倒计时）
 *   colorError    → 红（危险）
 */

type Palette = {
  primary: string;
  primaryHover: string;
  info: string;
  success: string;
  warning: string;
  error: string;
  bgLayout: string;
  bgContainer: string;
  bgElevated: string;
  bgSpotlight: string;
  border: string;
  borderSecondary: string;
  text: string;
  textSecondary: string;
  textTertiary: string;
  textQuaternary: string;
  textDescription: string;
  controlOutline: string;
};

const DARK: Palette = {
  primary: "#ffe600",
  primaryHover: "#fff04d",
  info: "#4aa8ff",
  success: "#46d98a",
  warning: "#ff8a1f",
  error: "#ff4d4d",
  bgLayout: "#16181a",
  bgContainer: "#22262a",
  bgElevated: "#2a2f34",
  bgSpotlight: "#2a2f34",
  border: "rgba(255,255,255,0.17)",
  borderSecondary: "rgba(255,255,255,0.09)",
  text: "#f0f2f3",
  textSecondary: "rgba(240,242,243,0.8)",
  textTertiary: "rgba(240,242,243,0.64)",
  textQuaternary: "rgba(240,242,243,0.48)",
  textDescription: "rgba(240,242,243,0.64)",
  controlOutline: "rgba(255,230,0,0.2)",
};

/**
 * 浅色：柠檬黄在白底对比度仅 1.4:1，所以主色压暗为 #d9a400，
 * 与 tokens.css 的 html[data-theme="light"] 保持一致。
 */
const LIGHT: Palette = {
  primary: "#d9a400",
  primaryHover: "#b88a00",
  info: "#0a6fc2",
  success: "#0d7a45",
  warning: "#a84700",
  error: "#c41f1f",
  bgLayout: "#eeede9",
  bgContainer: "#fbfaf7",
  bgElevated: "#f0efea",
  bgSpotlight: "#e4e2dc",
  border: "rgba(22,24,26,0.17)",
  borderSecondary: "rgba(22,24,26,0.09)",
  text: "#16181a",
  textSecondary: "rgba(22,24,26,0.8)",
  textTertiary: "rgba(22,24,26,0.66)",
  textQuaternary: "rgba(22,24,26,0.54)",
  textDescription: "rgba(22,24,26,0.66)",
  controlOutline: "rgba(217,164,0,0.25)",
};

export function getAntdTheme(mode: "dark" | "light" = "dark"): ThemeConfig {
  const p = mode === "light" ? LIGHT : DARK;
  const dark = mode === "dark";

  return {
    algorithm: dark ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
    token: {
      colorPrimary: p.primary,
      colorInfo: p.info,
      colorSuccess: p.success,
      colorWarning: p.warning,
      colorError: p.error,
      colorLink: p.primary,
      colorLinkHover: p.primaryHover,

      // 直角：终末地风格不用圆角（胶囊控件由自己的 .btn 类处理）
      borderRadius: 0,
      borderRadiusLG: 0,
      borderRadiusSM: 0,
      borderRadiusXS: 0,

      fontSize: 13,
      fontFamily:
        '"Noto Sans SC", -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif',
      fontFamilyCode: '"JetBrains Mono", ui-monospace, "SF Mono", Menlo, monospace',

      colorBgLayout: p.bgLayout,
      colorBgContainer: p.bgContainer,
      colorBgElevated: p.bgElevated,
      colorBgSpotlight: p.bgSpotlight,
      colorBorder: p.border,
      colorBorderSecondary: p.borderSecondary,
      colorSplit: p.borderSecondary,

      colorText: p.text,
      colorTextBase: p.text,
      colorTextHeading: p.text,
      colorTextLabel: p.textSecondary,
      colorTextSecondary: p.textSecondary,
      colorTextTertiary: p.textTertiary,
      colorTextQuaternary: p.textQuaternary,
      colorTextDescription: p.textDescription,
      colorTextPlaceholder: p.textQuaternary,
      colorIcon: p.textTertiary,
      colorIconHover: p.text,

      // 不用柔和阴影
      boxShadow: "none",
      boxShadowSecondary: "none",
      boxShadowTertiary: "none",
      controlOutline: p.controlOutline,
      controlOutlineWidth: 2,

      motionDurationFast: "0.14s",
      motionDurationMid: "0.24s",
      motionDurationSlow: "0.42s",
      motionEaseInOut: "cubic-bezier(0.22,0.68,0.32,1)",
      motionEaseOut: "cubic-bezier(0.16,1,0.3,1)",
    },
    components: {
      Layout: { headerBg: "transparent", siderBg: "transparent", bodyBg: "transparent" },
      Menu: {
        itemBg: "transparent",
        itemSelectedBg: dark ? "rgba(255,230,0,0.12)" : "rgba(255,230,0,0.2)",
        itemSelectedColor: p.primary,
        itemHoverBg: dark ? "rgba(255,255,255,0.04)" : "rgba(22,24,26,0.04)",
        itemBorderRadius: 0,
        itemHeight: 32,
        activeBarBorderWidth: 0,
      },
      Button: {
        controlHeight: 30,
        borderRadius: 0,
        borderRadiusLG: 0,
        borderRadiusSM: 0,
        fontWeight: 500,
        defaultBg: p.bgElevated,
        defaultBorderColor: p.border,
        defaultColor: p.textSecondary,
        primaryColor: "#16181a",
      },
      Input: {
        controlHeight: 30,
        borderRadius: 0,
        colorBgContainer: dark ? "#1b1e21" : "#ffffff",
        activeBorderColor: p.primary,
        hoverBorderColor: dark ? "rgba(255,230,0,0.5)" : "rgba(217,164,0,0.55)",
      },
      InputNumber: { controlHeight: 30, borderRadius: 0, colorBgContainer: dark ? "#1b1e21" : "#ffffff" },
      Select: {
        controlHeight: 30,
        borderRadius: 0,
        colorBgContainer: dark ? "#1b1e21" : "#ffffff",
        optionSelectedBg: dark ? "rgba(255,230,0,0.12)" : "rgba(255,230,0,0.2)",
        optionSelectedColor: p.primary,
      },
      DatePicker: {
        controlHeight: 30,
        borderRadius: 0,
        colorBgContainer: dark ? "#1b1e21" : "#ffffff",
        cellActiveWithRangeBg: dark ? "rgba(255,230,0,0.12)" : "rgba(255,230,0,0.2)",
      },
      Modal: {
        borderRadiusLG: 0,
        contentBg: p.bgContainer,
        headerBg: p.bgElevated,
        titleColor: p.text,
      },
      Drawer: { colorBgElevated: dark ? "#1b1e21" : "#f4f3ef" },
      Tag: { borderRadiusSM: 0, defaultBg: "transparent", defaultColor: p.textSecondary },
      Segmented: {
        trackBg: p.bgContainer,
        itemSelectedBg: p.primary,
        itemSelectedColor: "#16181a",
        itemColor: p.textTertiary,
        borderRadius: 0,
        borderRadiusSM: 0,
      },
      Empty: { colorTextDescription: p.textTertiary },
      Tooltip: { colorBgSpotlight: dark ? "#343a40" : "#16181a", borderRadius: 0 },
      Popover: { colorBgElevated: p.bgContainer, borderRadiusLG: 0 },
      Dropdown: { colorBgElevated: p.bgContainer, borderRadiusLG: 0 },
      Message: { contentBg: p.bgElevated },
      Progress: { defaultColor: p.primary, remainingColor: p.border },
      Switch: {
        colorPrimary: dark ? "#ffe600" : "#16181a",
        colorPrimaryHover: dark ? "#fff04d" : "#2a2f34",
        colorTextQuaternary: dark ? "#4a5058" : "#6c7075",
        colorTextTertiary: dark ? "#5b626b" : "#55595e",
        handleBg: dark ? "#16181a" : "#fbfaf7",
      },
      Checkbox: { colorPrimary: p.primary, borderRadiusSM: 0 },
      Radio: { colorPrimary: p.primary },
      Table: {
        headerBg: dark ? "rgba(255,255,255,0.03)" : "rgba(22,24,26,0.03)",
        rowHoverBg: dark ? "rgba(255,255,255,0.035)" : "rgba(22,24,26,0.035)",
        borderColor: p.borderSecondary,
      },
      Skeleton: { colorFill: p.bgContainer, colorFillContent: p.bgElevated },
      Spin: { colorPrimary: p.primary },
    },
  };
}
