import react from "@vitejs/plugin-react";
import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import { createHtmlPlugin } from "vite-plugin-html";

export default defineConfig(({ command }) => ({
  base: "/",
  plugins: [
    react(),
    createHtmlPlugin({
      inject: {
        data: {
          logo: process.env.VITE_APP_LOGO || "/favicon.ico",
          title: process.env.VITE_APP_TITLE || "Online Resume",
        },
      },
    }),
  ],
  define:
    command === "build"
      ? {
          "import.meta.env.VITE_APP_LOGO": JSON.stringify(
            process.env.VITE_APP_LOGO || ""
          ),
          "import.meta.env.VITE_APP_TITLE": JSON.stringify(
            process.env.VITE_APP_TITLE || "Online Resume"
          ),
        }
      : {},
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  server: {
    proxy: {
      "/api": {
        target: "http://localhost:4000",
        rewrite: (path) => path.replace(/^\/api/, ""),
        changeOrigin: true,
      },
    },
  },
}));
