import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "**/.next/**",
    ".vercel/**",
    ".codex-audits/**",
    ".codex-audit/**",
    ".codex-deck/**",
    ".codex-worktrees/**",
    ".pricing-release-worktree/**",
    ".codex/**",
    "artifacts/**",
    "deliverables/**",
    "output/**",
    "out/**",
    "build/**",
    "mobile/android/**",
    "mobile/generated/**",
    "mobile/ios/**",
    "mobile/ios-first-party/App/App/public/**",
    // The supervised coaching simulator copies the same generated native bundle.
    "mobile/.family-sim-*/App/App/public/app.js",
    "mobile/bundled/app.js",
    "mobile/bundled-first-party/**",
    "tmp/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
