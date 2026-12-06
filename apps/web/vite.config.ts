import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  // @lifeos/shared 是 workspace 内的 CJS 产物，必须预打包成 ESM，浏览器才能拿到命名导出
  optimizeDeps: { include: ["@lifeos/shared"] },
  server: {
    port: 5174,
    strictPort: true,
    proxy: {
      "/api": { target: "http://localhost:8100", changeOrigin: true },
    },
  },
  build: {
    outDir: "dist",
    commonjsOptions: {
      // pnpm 符号链接下 @lifeos/shared 的真实路径不含 node_modules，
      // 默认 include 会导致 CJS 命名导出分析失败（"localDay" is not exported）
      include: [/node_modules/, /packages[/\\]shared[/\\]dist/],
      transformMixedEsModules: true,
    },
    rollupOptions: {
      output: {
        /**
         * 手动分包：把不常变的依赖拆成独立 chunk，浏览器可长期缓存。
         * 拆包前 16 个页面 + 全部 AntD 打进单个 1196KB 文件，
         * 首屏被迫下载全部；拆包后首屏只拿 react + 今日页。
         *
         * - react: 框架核心，永不变
         * - antd: 组件库，占 bundle 最大头
         * - icons: 图标库
         * - vendor: 其余第三方（query/router/dayjs）
         */
        /**
         * 只手动拆 antd（占 bundle 最大头、且不常变），其余交给 Rollup
         * 自动分包。
         *
         * 不要手动拆 react：强制分组会打断模块初始化顺序，产生
         * "Cannot read properties of undefined (reading 'createContext')"
         * 这类循环依赖错误。
         */
        manualChunks(id) {
          if (!id.includes("node_modules")) return;
          if (
            id.includes("node_modules/antd/") ||
            id.includes("@ant-design") ||
            id.includes("@rc-component") ||
            /node_modules\/rc-[a-z-]+\//.test(id)
          ) {
            return "antd";
          }
        },
      },
    },
  },
});
