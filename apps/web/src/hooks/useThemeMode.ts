import { useEffect, useState } from "react";

export type ThemeMode = "light" | "dark";
const STORAGE_KEY = "lifeos.theme";

/** 亮/暗主题：localStorage 持久化 + 同步到 <html class="dark">（Tailwind class 策略） */
export function useThemeMode() {
  const [mode, setMode] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved === "dark" ? "dark" : "light";
  });

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, mode);
    document.documentElement.classList.toggle("dark", mode === "dark");
  }, [mode]);

  return {
    mode,
    toggle: () => setMode((m) => (m === "light" ? "dark" : "light")),
  };
}
