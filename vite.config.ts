import { defineConfig } from "vite";
import tailwind from "@tailwindcss/vite";
import pkg from "./package.json" with { type: "json" };
export default defineConfig({
  plugins: [tailwind()],
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  optimizeDeps: { include: ["@huggingface/transformers"] },
  server: { host: "127.0.0.1", port: 1420, strictPort: true, watch: { ignored: ["**/src-tauri/**"] } },
});
