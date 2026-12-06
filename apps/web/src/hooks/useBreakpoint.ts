import { useEffect, useState } from "react";

/** 断点常量，与 styles/layout.css 的媒体查询保持一致 */
export const BREAKPOINTS = {
  sm: 768,
  md: 1024,
  lg: 1440,
} as const;

type Bp = keyof typeof BREAKPOINTS;

/**
 * 响应式断点 hook。
 * 返回 up(bp)：视口宽度 ≥ 该断点时为 true。
 * 用 matchMedia 订阅，不监听 resize，避免高频重渲染。
 */
export function useBreakpoint() {
  const [width, setWidth] = useState(() => (typeof window === "undefined" ? 1440 : window.innerWidth));

  useEffect(() => {
    const queries = (Object.keys(BREAKPOINTS) as Bp[]).map((k) => ({
      key: k,
      mql: window.matchMedia(`(min-width: ${BREAKPOINTS[k]}px)`),
    }));

    const sync = () => {
      for (const q of queries) {
        if (q.mql.matches) setWidth(BREAKPOINTS[q.key]);
      }
      setWidth(window.innerWidth);
    };

    sync();
    queries.forEach((q) => q.mql.addEventListener("change", sync));
    return () => queries.forEach((q) => q.mql.removeEventListener("change", sync));
  }, []);

  const up = (bp: Bp) => width >= BREAKPOINTS[bp];
  return { width, up };
}
