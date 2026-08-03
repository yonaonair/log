import eslintPluginAstro from "eslint-plugin-astro";
import globals from "globals";
import tseslint from "typescript-eslint";

export default [
  ...tseslint.configs.recommended,
  ...eslintPluginAstro.configs.recommended,
  {
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node,
      },
    },
  },
  { rules: { "no-console": "error" } },
  {
    // Vite plugin-hook interop shim deals with untyped third-party plugin
    // internals across a Rolldown/Vite hook-format transition — `any` is
    // unavoidable here.
    files: ["astro.config.ts"],
    rules: { "@typescript-eslint/no-explicit-any": "off" },
  },
  { ignores: ["dist/**", ".vercel/**", ".astro", "public/pagefind/**"] },
];
