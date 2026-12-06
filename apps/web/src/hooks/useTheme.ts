import { useCallback, useEffect, useState } from "react";

export type ThemeMode = "dark" | "light";

const STORAGE_KEY = "lifeos.theme";

/**
 * 主题切换：localStorage 持久化 + 同步到 <html data-theme>。
 *
 * 用 data-theme 而非 class，是为了与 Tailwind 的 darkMode: "class" 解耦——
 * 本项目的深浅差异全部由 styles/tokens.css 的变量覆盖实现，不依赖 Tailwind。
 *
 * 首帧闪烁由 index.html 里的内联脚本处理（见该文件），这里只负责后续切换。
 */
export function useTheme() {
  const [mode, setMode] = useState<ThemeMode>(() => {
    if (typeof window === "undefined") return "dark";
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved === "light" ? "light" : "dark";
  });

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", mode);
    try {
      localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      // 隐私模式下 localStorage 可能不可写，忽略即可
    }
  }, [mode]);

  const toggle = useCallback(() => setMode((m) => (m === "dark" ? "light" : "dark")), []);

  return { mode, toggle, setMode };
}
