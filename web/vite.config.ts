import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const allowedHosts = ["trivia-night-web-production.up.railway.app"];

export default defineConfig({
  plugins: [react()],
  preview: { allowedHosts, proxy: { "/api": process.env.TRIVIA_BACKEND_URL ?? "http://127.0.0.1:8080", "/media": process.env.TRIVIA_BACKEND_URL ?? "http://127.0.0.1:8080" } },
  server: {
    allowedHosts,
    port: 5173,
    proxy: { "/api": process.env.TRIVIA_BACKEND_URL ?? "http://127.0.0.1:8080", "/media": process.env.TRIVIA_BACKEND_URL ?? "http://127.0.0.1:8080" },
  },
});
