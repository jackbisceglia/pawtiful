import { plugin as htmlServer } from "effect/ui/html/HtmlServerVite";
import { defineConfig } from "vite";

export default defineConfig({
  build: { outDir: "dist/client" },
  // Finding packages mid-render makes Vite reject the URLs it already sent the browser.
  optimizeDeps: { noDiscovery: true },
  plugins: [htmlServer({ entry: "/src/entry.server.ts", serverOutDir: "dist/server" })],
  server: { port: 4320, strictPort: true },
  envDir:
    process.env.ALCHEMY_CLOUDFLARE_VITE_INJECTED === "1" ? false : "../..",
});
