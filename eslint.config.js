import js from "@eslint/js";
import tseslint from "typescript-eslint";
import { defineConfig } from "eslint/config";
export default defineConfig({ ignores: ["target/**", ".tools/**"] }, js.configs.recommended, {
  files: ["**/*.ts"],
  extends: [tseslint.configs.recommended],
  rules: {
    "no-eval": "error",
    eqeqeq: "error",
    "@typescript-eslint/consistent-type-imports": "error",
  },
});
