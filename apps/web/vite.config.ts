import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const port = Number(process.env.NOK_WEB_PORT ?? 5173);

export default defineConfig({
  // Servers running side by side would replace each other's cached dependencies.
  cacheDir: port === 5173 ? undefined : `node_modules/.vite-${port}`,
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  server: { port, strictPort: true },
});
