import { defineConfig, Plugin } from "vite";
import fs from "node:fs";
import path from "node:path";

/** Writes dist/sw.js with a precache list of every built file, versioned per build. */
function serviceWorker(): Plugin {
  let outDir = "dist";
  return {
    name: "hexbound-sw",
    apply: "build",
    configResolved(c) { outDir = c.build.outDir; },
    closeBundle() {
      const files: string[] = [];
      const walk = (d: string) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else files.push(path.relative(outDir, p).split(path.sep).join("/")); } };
      walk(outDir);
      const list = ["./", ...files.filter((f) => f !== "sw.js" && !f.endsWith(".map") && !f.endsWith(".woff") && !f.startsWith("audio/music/")).map((f) => "./" + f)];
      const tpl = fs.readFileSync("sw-template.js", "utf8");
      fs.writeFileSync(path.join(outDir, "sw.js"), tpl.replace("__VERSION__", Date.now().toString(36)).replace("__PRECACHE__", JSON.stringify(list)));
    },
  };
}

// GitHub Pages serves the site from /hexbound/. Capacitor (iOS app) loads from the bundle root, so use relative paths there.
export default defineConfig(({ mode }) => ({
  base: mode === "capacitor" ? "./" : "/hexbound/",
  build: { outDir: "dist", assetsInlineLimit: 0, chunkSizeWarningLimit: 2500, target: "es2020" },
  plugins: [serviceWorker()],
  server: { host: true },
}));
