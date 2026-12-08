import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// 開發時 /api 轉給 Node.js API（本機預設 3002 埠；Docker 開發模式用 VITE_API_TARGET=http://api:3002）
// DOCKER_POLL=1：Docker 掛載的資料夾收不到檔案變更通知，改用輪詢
export default defineConfig({
  plugins: [react()],
  // Bootstrap 5.3 的 Sass 原始碼還用 @import 等舊語法：只隱藏套件內的提醒，自己的檔案照常檢查
  css: { preprocessorOptions: { scss: { api: "modern-compiler", quietDeps: true, silenceDeprecations: ["import", "global-builtin", "color-functions", "legacy-js-api"] } } },
  server: {
    port: 5173,
    proxy: { "/api": { target: process.env.VITE_API_TARGET || "http://localhost:3002", changeOrigin: false } },
    watch: process.env.DOCKER_POLL === "1" ? { usePolling: true, interval: 300 } : undefined,
  },
  build: { outDir: "dist", sourcemap: false, chunkSizeWarningLimit: 900, target: ["es2020", "safari15", "chrome90", "firefox90", "edge90"], cssTarget: ["safari15", "chrome90", "firefox90", "edge90"] },
});
