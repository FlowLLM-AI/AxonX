import { defineConfig } from "vite";

const token = process.env.AXON_READ_TOKEN;
const proxy = {
  "^/api/(result_catalog|online_result|comparison_result|backtest_result)$": {
    target: process.env.AXON_URL || "http://127.0.0.1:8081",
    headers: token ? { Authorization: "Bearer " + token } : {},
    rewrite: (path) => path.slice(4),
  },
};
export default defineConfig({ server: { proxy }, preview: { proxy } });
