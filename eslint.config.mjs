import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";

export default defineConfig([
  ...nextVitals,
  {
    files: ["src/app/home.js"],
    rules: {
      // The A-Frame update loop intentionally owns these ref-backed values.
      "react-hooks/refs": "off",
      // Component registration triggers the first scene render.
      "react-hooks/set-state-in-effect": "off",
    },
  },
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts"]),
]);
