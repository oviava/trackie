import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";

const headers = { "Content-Security-Policy": "frame-ancestors 'none'" };
export default defineConfig({
  resolve: { tsconfigPaths: true },
  server: { headers, host: "127.0.0.1", port: 4317, strictPort: true },
  preview: { headers, host: "127.0.0.1", port: 4317, strictPort: true },
  plugins: [tailwind(), tanstackStart(), react()],
});
