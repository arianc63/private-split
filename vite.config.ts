import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// @anomaorg/arm-bindings locates its WASM binary relative to import.meta.url;
// Vite dev pre-bundling would break that path, so exclude it (per SDK README).
export default defineConfig({
  plugins: [react()],
  optimizeDeps: { exclude: ["@anomaorg/arm-bindings"] },
});
