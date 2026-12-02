// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression (compressPublicAssets, vite-plugin-compression):
// hosting already compresses at the edge.
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

// GitHub Pages build (GITHUB_PAGES=true, set only by .github/workflows/deploy.yml):
// the three pages are prerendered to static HTML under the repo sub-path, and a
// 404.html SPA shell catches deep links. Without the variable the build is the
// unchanged Lovable/Cloudflare build.
const githubPages = process.env["GITHUB_PAGES"] === "true";

export default defineConfig({
  ...(githubPages ? { vite: { base: "/senegal-route-optimizer/" } } : {}),
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
    ...(githubPages
      ? {
          prerender: { enabled: true, crawlLinks: true, failOnError: true },
          pages: [{ path: "/" }, { path: "/algorithme" }, { path: "/complexite" }],
          spa: { enabled: true, prerender: { outputPath: "/404.html" } },
        }
      : {}),
  },
});
