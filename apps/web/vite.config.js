import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// 開發時 /api 轉給本機的 Node.js API（apps/api，預設 3002 埠）
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { "/api": { target: "http://localhost:3002", changeOrigin: false } },
  },
  build: { outDir: "dist", sourcemap: false, chunkSizeWarningLimit: 900, target: ["es2020", "safari15", "chrome90", "firefox90", "edge90"], cssTarget: ["safari15", "chrome90", "firefox90", "edge90"] },
});
