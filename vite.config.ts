import { defineConfig } from "vite";
import { spawn } from "node:child_process";

export default defineConfig({
  server: { proxy: { "/api": "http://127.0.0.1:3000" } },
  plugins: [
    {
      name: "pactmesh-api",
      configureServer(server) {
        const api = spawn(
          process.execPath,
          ["--import", "tsx", "server/index.ts"],
          { stdio: "inherit" },
        );
        server.httpServer?.once("close", () => api.kill());
        process.once("exit", () => api.kill());
      },
    },
  ],
});
