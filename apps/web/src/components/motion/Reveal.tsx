import { createElement, useCallback, useRef, useState, type ReactNode, type Ref } from "react";

/**
 * 滚动出现：元素进入视口时加 is-in，触发折叠展开入场。
 * 只触发一次；已触发过的元素在路由切换后不会重播。
 *
 * 必须用回调 ref：列表容器要等数据到了才渲染。普通 ref + 只在首次
 * effect 里 observe 的写法，在数据未缓存时会拿到空 ref，之后容器挂上来
 * 也不再触发 —— 子项永远停在 opacity:0，页面看起来像一直没加载完。
 */
export function useReveal<T extends HTMLElement = HTMLDivElement>(options?: {
  /** 视口触发比例，默认 0.12 */
  threshold?: number;
  /** 提前量：底部留白，默认 -40px */
  rootMargin?: string;
  /** 是否立即播放（用于首屏关键内容） */
  immediate?: boolean;
}) {
  const threshold = options?.threshold ?? 0.12;
  const rootMargin = options?.rootMargin ?? "0px 0px -40px 0px";
  const [shown, setShown] = useState(options?.immediate ?? false);
  const watchRef = useRef<{ io: IntersectionObserver | null; timer: ReturnType<typeof setTimeout> | null }>({
    io: null,
    timer: null,
  });

  const ref = useCallback(
    (el: T | null) => {
      const watch = watchRef.current;
      watch.io?.disconnect();
      watch.io = null;
      if (watch.timer) clearTimeout(watch.timer);
      watch.timer = null;
      if (!el || shown) return;

      const reveal = () => {
        watch.io?.disconnect();
        watch.io = null;
        if (watch.timer) clearTimeout(watch.timer);
        watch.timer = null;
        setShown(true);
      };

      // 环境不支持 IntersectionObserver 时直接显示，避免内容不可见
      if (typeof IntersectionObserver === "undefined") {
        reveal();
        return;
      }

      const io = new IntersectionObserver(
        (entries) => {
          if (entries.some((en) => en.isIntersecting)) reveal();
        },
        { threshold, rootMargin },
      );
      io.observe(el);
      watch.io = io;

      // 兜底：观察器因任何原因没回调（内嵌环境、渲染时机），元素只要在视口内就直接显示。
      // 内容停在 opacity:0 看起来就像"一直没加载完"，宁可少一次入场动画。
      watch.timer = setTimeout(() => {
        const r = el.getBoundingClientRect();
        const inView = r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < window.innerHeight;
        if (inView) reveal();
      }, 600);
    },
    // shown 翻转后 React 会先用 null 调一次旧回调（自动断开），再用新回调挂回去；
    // 卸载时同样以 null 调用 —— 断开与清理都在回调开头，这里不需要 effect 清理函数。
    // （StrictMode 会在挂载后立刻模拟一次卸载并执行 effect 清理，那样会断掉刚建好的观察器。）
    [shown, threshold, rootMargin],
  );

  return { ref: ref as Ref<T>, shown };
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
export function Reveal({ children, delay = 0, className = "", as: tag = "div" }: RevealProps) {
  const { ref, shown } = useReveal<HTMLDivElement>();
  // 联合标签类型直接写 JSX 会报 ref 类型不兼容，用 createElement 统一构造
  return createElement(
    tag,
    {
      ref,
      className: `reveal ${shown ? "is-in" : ""} ${className}`.trim(),
      style: delay ? ({ "--delay": `${delay}ms` } as React.CSSProperties) : undefined,
    },
    children,
  );
}
