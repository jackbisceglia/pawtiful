import { defineConfig } from "vite";

export default defineConfig({
  server: { port: 4320, strictPort: true },
  envDir:
    process.env.ALCHEMY_CLOUDFLARE_VITE_INJECTED === "1" ? false : "../..",
});
