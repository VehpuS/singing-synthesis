/// <reference types="vitest" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";

// https://vitejs.dev/config/
export default defineConfig({
    plugins: [react()],
    test: {
        environment: "jsdom",
        globals: true,
        setupFiles: "./src/tests/setup.ts",
    },
    worker: {
        // The oddvoices worker imports an ES module, so the worker bundle must be an ES module too.
        format: "es",
    },
    optimizeDeps: {
        exclude: ["@rollup/browser"],
    },
});
