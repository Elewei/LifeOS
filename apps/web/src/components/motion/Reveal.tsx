import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * 滚动出现：元素进入视口时加 is-in，触发折叠展开入场。
 * 只触发一次；已触发过的元素在路由切换后不会重播。
 */
export function useReveal<T extends HTMLElement = HTMLDivElement>(options?: {
  /** 视口触发比例，默认 0.12 */
  threshold?: number;
  /** 提前量：底部留白，默认 -40px */
  rootMargin?: string;
  /** 是否立即播放（用于首屏关键内容） */
  immediate?: boolean;
}) {
  const ref = useRef<T | null>(null);
  const [shown, setShown] = useState(options?.immediate ?? false);

  useEffect(() => {
    if (shown) return;
    const el = ref.current;
    if (!el) return;

    // 环境不支持 IntersectionObserver 时直接显示，避免内容不可见
    if (typeof IntersectionObserver === "undefined") {
      setShown(true);
      return;
    }

    const io = new IntersectionObserver(
      (entries) => {
        for (const en of entries) {
          if (!en.isIntersecting) continue;
          setShown(true);
          io.disconnect();
          break;
        }
      },
      {
        threshold: options?.threshold ?? 0.12,
        rootMargin: options?.rootMargin ?? "0px 0px -40px 0px",
      },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [shown, options?.threshold, options?.rootMargin]);

  return { ref, shown };
}

/**
 * 依次延迟入场：容器进入视口后，is-in 加到容器上，
 * 子元素按 nth-child 递增延迟（见 styles/motion.css 的 .stagger）。
 */
export function useStagger<T extends HTMLElement = HTMLDivElement>() {
  const { ref, shown } = useReveal<T>({ threshold: 0.05 });
  return { ref, shown, className: shown ? "stagger is-in" : "stagger" };
}

/**
 * 滚动容器内的进度条：进入视口后把 is-ready 加到 .bar-fill 上，
 * 让 transform 从 scaleX(0) 过渡到 scaleX(var(--w))。
 */
export function useBarReveal<T extends HTMLElement = HTMLDivElement>() {
  const { ref, shown } = useReveal<T>({ threshold: 0.2 });
  return { ref, shown };
}

interface RevealProps {
  children: ReactNode;
  /** 入场延迟（毫秒），用于同屏多模块错峰 */
  delay?: number;
  className?: string;
  as?: "div" | "section" | "article";
}

/** 入场容器：折叠展开 + 透明度；内部 .stagger / .bar-fill 需自行用 useStagger / useBarReveal */
export function Reveal({ children, delay = 0, className = "", as: Tag = "div" }: RevealProps) {
  const { ref, shown } = useReveal<HTMLDivElement>();
  return (
    <Tag
      ref={ref as React.RefObject<never>}
      className={`reveal ${shown ? "is-in" : ""} ${className}`.trim()}
      style={delay ? ({ "--delay": `${delay}ms` } as React.CSSProperties) : undefined}
    >
      {children}
    </Tag>
  );
}
