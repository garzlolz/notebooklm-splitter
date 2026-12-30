import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "electron-vite";
import type { Plugin } from "vite";

/** 開發模式的熱更新需要 inline script 與 WebSocket；正式版維持嚴格的 CSP。 */
const relaxCspInDev: Plugin = {
  name: "relax-csp-in-dev",
  apply: "serve",
  transformIndexHtml: (html) =>
    html.replace("script-src 'self'", "script-src 'self' 'unsafe-inline'").replace("connect-src 'self'", "connect-src 'self' ws:"),
};

export default defineConfig({
  main: {},
  // sandbox 模式下 preload 只能是 CommonJS
  preload: { build: { rollupOptions: { output: { format: "cjs", entryFileNames: "[name].cjs" } } } },
  renderer: { plugins: [react(), tailwindcss(), relaxCspInDev] },
});
