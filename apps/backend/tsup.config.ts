import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts", "src/scripts/create-tenant.ts", "src/services/proctoring/ai-worker-process.ts"],
  format: ["esm"],
  target: "node20",
  platform: "node",
  sourcemap: true,
  clean: true,
  // Bundle workspace sources; keep Prisma (including generated master/company clients), native modules, and runtime TypeScript external.
  noExternal: ["@verity/shared", "@verity/db"],
  external: [
    "@prisma/client",
    ".prisma/client",
    "typescript",
    "canvas",
    "onnxruntime-node",
  ],
  esbuildPlugins: [
    {
      name: "externalize-prisma-generated",
      setup(build) {
        build.onResolve({ filter: /generated\/(master|company)\/index\.js$/ }, (args) => {
          const match = args.path.match(/generated\/(master|company)\/index\.js$/);
          if (!match) return null;
          return {
            path: `../../../packages/db/generated/${match[1]}/index.js`,
            external: true,
          };
        });
      },
    },
  ],
  loader: { ".json": "json" },
});
