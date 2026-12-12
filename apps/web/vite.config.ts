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
      /**
       * 分包交给 Rollup 按动态导入边界自动切分。
       *
       * 不要手动拆 react：强制分组会打断模块初始化顺序，产生
       * "Cannot read properties of undefined (reading 'createContext')"
       * 这类循环依赖错误。
       *
       * 也不要把 antd 强制并成一个 chunk：入口（ConfigProvider / App）会
       * 静态引用它，结果日期选择器、表单等只有懒加载页面才用的组件全部
       * 跟着首屏下载。自动切分后，这些组件只进入实际使用它们的页面分块。
       */
    },
    // 构建清单：核对"首屏必须下载多少"用（node scripts/bundle-report.mjs）
    manifest: true,
  },
});
