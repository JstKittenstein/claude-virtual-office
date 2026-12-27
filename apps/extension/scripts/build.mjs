import { build } from "esbuild";
import { cp, mkdir, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL("..", import.meta.url)));
await rm("dist", { recursive: true, force: true });
await mkdir("dist");
await build({ entryPoints: ["src/background.ts", "src/content.ts", "src/popup.ts"], bundle: true,
  format: "iife", target: "chrome120", outdir: "dist" });
await cp("static", "dist", { recursive: true });
