import { copyFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "vite";

function copyPreciosPlugin() {
  let outDir = "dist";
  return {
    name: "copy-precios-json",
    configResolved(config) {
      outDir = config.build.outDir;
    },
    writeBundle() {
      const src = resolve(process.cwd(), "precios.json");
      if (existsSync(src)) {
        copyFileSync(src, resolve(process.cwd(), outDir, "precios.json"));
      }
    }
  };
}

export default defineConfig({
  base: process.env.BASE_URL || "./",
  plugins: [copyPreciosPlugin()]
});
