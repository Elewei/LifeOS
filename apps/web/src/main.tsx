import React from "react";
import ReactDOM from "react-dom/client";
import { App as AntdApp } from "antd";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { App } from "./App";

// 样式加载顺序：tailwind → token → base → layout → components → motion
// token 必须最先（提供 CSS 变量），base 在 tailwind 之后以覆盖 preflight
import "./index.css";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/layout.css";
import "./styles/components.css";
import "./styles/motion.css";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 15_000 },
  },
});

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      {/* ConfigProvider 在 App 内部，因为它需要跟随主题切换 */}
      <AntdApp>
        <App />
      </AntdApp>
    </QueryClientProvider>
  </React.StrictMode>,
);
