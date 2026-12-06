import { theme as antdTheme, type ThemeConfig } from "antd";

/**
 * AntD 主题：把 AntD 组件的视觉拉齐到终末地风格。
 *
 * AntD 在本项目里只负责行为层 —— 表单校验、Select 键盘交互、DatePicker、
 * Modal/Drawer 的焦点管理与无障碍。视觉一律由 token 与 styles/components.css
 * 接管：直角、细线、柠檬黄主色、无阴影。
 *
 * 颜色语义对齐（详见 styles/tokens.css）：
 *   colorPrimary  → 黄（系统行动 / 选中）
 *   colorInfo     → 蓝（量值与流程）
 *   colorSuccess  → 绿（确认）
 *   colorWarning  → 橙（提醒 / 倒计时）
 *   colorError    → 红（危险）
 */
export function getAntdTheme(): ThemeConfig {
  return {
    algorithm: antdTheme.darkAlgorithm,
    token: {
      colorPrimary: "#ffe600",
      colorInfo: "#4aa8ff",
      colorSuccess: "#46d98a",
      colorWarning: "#ff8a1f",
      colorError: "#ff4d4d",
      colorLink: "#ffe600",
      colorLinkHover: "#fff04d",

      // 直角：终末地风格不用圆角（胶囊控件由自己的 .btn 类处理）
      borderRadius: 0,
      borderRadiusLG: 0,
      borderRadiusSM: 0,
      borderRadiusXS: 0,

      fontSize: 13,
      fontFamily:
        '"Noto Sans SC", -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif',
      fontFamilyCode: '"JetBrains Mono", ui-monospace, "SF Mono", Menlo, monospace',

      // 材质
      colorBgLayout: "#16181a",
      colorBgContainer: "#22262a",
      colorBgElevated: "#2a2f34",
      colorBgSpotlight: "#2a2f34",
      colorBorder: "rgba(255,255,255,0.17)",
      colorBorderSecondary: "rgba(255,255,255,0.09)",
      colorSplit: "rgba(255,255,255,0.09)",

      colorText: "#f0f2f3",
      colorTextSecondary: "rgba(240,242,243,0.68)",
      colorTextTertiary: "rgba(240,242,243,0.44)",
      colorTextQuaternary: "rgba(240,242,243,0.24)",
      colorTextDescription: "rgba(240,242,243,0.44)",

      // 不用柔和阴影
      boxShadow: "none",
      boxShadowSecondary: "none",
      boxShadowTertiary: "none",
      controlOutline: "rgba(255,230,0,0.2)",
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
        itemSelectedBg: "rgba(255,230,0,0.12)",
        itemSelectedColor: "#ffe600",
        itemHoverBg: "rgba(255,255,255,0.04)",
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
        defaultBg: "#2a2f34",
        defaultBorderColor: "rgba(255,255,255,0.17)",
        defaultColor: "rgba(240,242,243,0.68)",
        primaryColor: "#16181a",
      },
      Input: {
        controlHeight: 30,
        borderRadius: 0,
        colorBgContainer: "#1b1e21",
        activeBorderColor: "#ffe600",
        hoverBorderColor: "rgba(255,230,0,0.5)",
      },
      InputNumber: { controlHeight: 30, borderRadius: 0, colorBgContainer: "#1b1e21" },
      Select: {
        controlHeight: 30,
        borderRadius: 0,
        colorBgContainer: "#1b1e21",
        optionSelectedBg: "rgba(255,230,0,0.12)",
        optionSelectedColor: "#ffe600",
      },
      DatePicker: {
        controlHeight: 30,
        borderRadius: 0,
        colorBgContainer: "#1b1e21",
        cellActiveWithRangeBg: "rgba(255,230,0,0.12)",
      },
      Modal: {
        borderRadiusLG: 0,
        contentBg: "#22262a",
        headerBg: "#2a2f34",
        titleColor: "#f0f2f3",
      },
      Drawer: { colorBgElevated: "#1b1e21" },
      Tag: { borderRadiusSM: 0, defaultBg: "transparent", defaultColor: "rgba(240,242,243,0.68)" },
      Segmented: {
        trackBg: "#22262a",
        itemSelectedBg: "#ffe600",
        itemSelectedColor: "#16181a",
        itemColor: "rgba(240,242,243,0.44)",
        borderRadius: 0,
        borderRadiusSM: 0,
      },
      Empty: { colorTextDescription: "rgba(240,242,243,0.44)" },
      Tooltip: { colorBgSpotlight: "#343a40", borderRadius: 0 },
      Popover: { colorBgElevated: "#22262a", borderRadiusLG: 0 },
      Dropdown: { colorBgElevated: "#22262a", borderRadiusLG: 0 },
      Message: { contentBg: "#2a2f34" },
      Progress: { defaultColor: "#ffe600", remainingColor: "rgba(255,255,255,0.17)" },
      Switch: { colorPrimary: "#ffe600", colorPrimaryHover: "#fff04d" },
      Checkbox: { colorPrimary: "#ffe600", borderRadiusSM: 0 },
      Radio: { colorPrimary: "#ffe600" },
      Table: {
        headerBg: "rgba(255,255,255,0.03)",
        rowHoverBg: "rgba(255,255,255,0.035)",
        borderColor: "rgba(255,255,255,0.09)",
      },
      Skeleton: { colorFill: "#22262a", colorFillContent: "#2a2f34" },
      Spin: { colorPrimary: "#ffe600" },
    },
  };
}
