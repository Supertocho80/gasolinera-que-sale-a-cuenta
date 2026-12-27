import { createHash } from "node:crypto";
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

// GitHub Pages no permite cabeceras propias, así que la CSP va en un <meta>. El hash del
// script en línea se calcula aquí para que editarlo no lo deje bloqueado.
export function politicaCsp(html) {
  const hashes = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
    .map((m) => `'sha256-${createHash("sha256").update(m[1]).digest("base64")}'`);
  return [
    ["script-src", "'self'", ...hashes, "https://accounts.google.com/gsi/client"].join(" "),
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; ");
}

function cspPlugin() {
  return {
    name: "csp-meta",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler: (html) => html.replace(
        /<meta charset="utf-8"\s*\/?>/i,
        (m) => `${m}\n<meta http-equiv="Content-Security-Policy" content="${politicaCsp(html)}">`,
      ),
    },
  };
}

export default defineConfig({
  base: process.env.BASE_URL || "./",
  plugins: [copyPreciosPlugin(), cspPlugin()]
});
