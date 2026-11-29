import { theme as antdTheme, type ThemeConfig } from "antd";

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Helvetica Neue", Arial, sans-serif';

/** 翠绿主题：亮 / 暗两套 AntD token */
export function getAntdTheme(mode: "light" | "dark"): ThemeConfig {
  const dark = mode === "dark";
  return {
    algorithm: dark ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
    token: {
      colorPrimary: "#10b981",
      colorInfo: "#10b981",
      colorLink: dark ? "#34d399" : "#059669",
      colorSuccess: "#10b981",
      borderRadius: 10,
      fontSize: 14,
      fontFamily: FONT_STACK,
      colorBgLayout: dark ? "#0e1210" : "#f5f8f6",
      colorBgContainer: dark ? "#151b18" : "#ffffff",
      colorBorder: dark ? "rgba(255,255,255,0.14)" : "rgba(16,24,40,0.12)",
      colorBorderSecondary: dark ? "rgba(255,255,255,0.08)" : "rgba(16,24,40,0.07)",
      colorText: dark ? "rgba(237,247,242,0.92)" : "rgba(16,24,40,0.88)",
      colorTextSecondary: dark ? "rgba(237,247,242,0.62)" : "rgba(16,24,40,0.6)",
      boxShadow: "0 6px 24px -8px rgba(16,24,40,0.18)",
    },
    components: {
      Layout: { headerBg: "transparent", siderBg: "transparent", bodyBg: "transparent" },
      Menu: {
        itemBg: "transparent",
        itemSelectedBg: dark ? "rgba(16,185,129,0.18)" : "rgba(16,185,129,0.13)",
        itemHoverBg: dark ? "rgba(255,255,255,0.05)" : "rgba(16,24,40,0.04)",
        itemMarginInline: 10,
        itemBorderRadius: 9,
        itemHeight: 38,
        activeBarBorderWidth: 0,
        groupTitleFontSize: 12,
      },
      Card: { paddingLG: 20 },
      Button: { controlHeight: 34, borderRadius: 9, fontWeight: 500 },
      Input: { controlHeight: 34, borderRadius: 9 },
      Select: { controlHeight: 34, borderRadius: 9 },
      DatePicker: { controlHeight: 34, borderRadius: 9 },
      Table: {
        headerBg: dark ? "rgba(255,255,255,0.03)" : "rgba(16,24,40,0.02)",
        rowHoverBg: dark ? "rgba(16,185,129,0.06)" : "rgba(16,185,129,0.05)",
      },
      Segmented: {
        itemSelectedBg: dark ? "rgba(16,185,129,0.2)" : "rgba(16,185,129,0.14)",
        trackBg: dark ? "rgba(255,255,255,0.05)" : "rgba(16,24,40,0.04)",
      },
      Tag: { borderRadiusSM: 6 },
      Popconfirm: {},
      Statistic: { contentFontSize: 22 },
    },
  };
}
