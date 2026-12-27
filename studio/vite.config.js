import { defineConfig } from "vite";

// Vite serves the HTML locally. The first API request can prompt for browser login.
const proxy = {
  "^/jobs/": {
    target: process.env.AXONX_URL || "http://127.0.0.1:8081",
    configure(server) {
      server.on("proxyRes", (response) => {
        if (response.statusCode === 401) {
          response.headers["www-authenticate"] ??=
            'Basic realm="Studio", charset="UTF-8"';
        }
      });
    },
  },
};

export default defineConfig({
  build: { outDir: "../axonx/static", emptyOutDir: true },
  server: { proxy },
  preview: { proxy },
});
