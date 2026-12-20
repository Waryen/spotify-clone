import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import prettier from "eslint-config-prettier/flat";
import boundaries from "eslint-plugin-boundaries";
import jsxA11y from "eslint-plugin-jsx-a11y";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import simpleImportSort from "eslint-plugin-simple-import-sort";
import globals from "globals";
import tseslint from "typescript-eslint";

const layer = (type, pattern = `src/${type}`) => ({ type, pattern, partialMatch: false });
const to = (...types) => ({ to: { element: { types } } });
// Features are imported through their index.ts only.
const featureApi = { to: { element: { type: "containers", fileInternalPath: "index.ts" } } };

export default defineConfig(
  globalIgnores(["dist", "coverage", "playwright-report", "test-results"]),
  {
    files: ["**/*.{ts,tsx}"],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
      jsxA11y.flatConfigs.recommended
    ],
    plugins: { "simple-import-sort": simpleImportSort },
    languageOptions: {
      globals: globals.browser
    },
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-unused-vars": ["error", { args: "none", ignoreRestSiblings: true }],
      "simple-import-sort/imports": "error",
      "simple-import-sort/exports": "error"
    }
  },
  {
    // The layers of docs/ARCHITECTURE.md: dependencies only flow downward.
    files: ["src/**/*.{ts,tsx}"],
    // Tests may set up whatever they need.
    ignores: ["src/**/*.test.{ts,tsx}", "src/setupTests.ts"],
    plugins: { boundaries },
    settings: {
      "import/resolver": { typescript: true },
      "boundaries/elements": [
        layer("routes"),
        layer("containers", "src/containers/*"),
        layer("services"),
        layer("ui"),
        layer("store"),
        layer("types"),
        layer("testing")
      ],
      // The entry point and the root component, which wire the layers together.
      "boundaries/files": [{ category: "app", pattern: "src/*" }]
    },
    rules: {
      "boundaries/no-unknown-files": "error",
      "boundaries/dependencies": [
        "error",
        {
          default: "disallow",
          policies: [
            {
              from: { file: { categories: "app" } },
              allow: [
                { to: { file: { categories: "app" } } },
                to("routes", "ui", "store", "types"),
                featureApi
              ]
            },
            {
              from: { element: { type: "routes" } },
              allow: [to("ui", "types"), featureApi]
            },
            {
              from: { element: { type: "containers" } },
              allow: [
                to("services", "types"),
                // The helpers features build their slices, sagas and hooks with.
                { to: { element: { type: "store", fileInternalPath: "toolkit/index.ts" } } },
                // The store is built from the features, which only need its types.
                { ...to("store"), dependency: { kind: "type" } }
              ]
            },
            { from: { element: { type: "services" } }, allow: to("types") },
            { from: { element: { type: "store" } }, allow: [to("types"), featureApi] },
            {
              // Test helpers. Only tests may import them.
              from: { element: { type: "testing" } },
              allow: [
                { to: { file: { categories: "app" } } },
                to("services", "store", "types", "testing")
              ]
            }
          ]
        }
      ]
    }
  },
  {
    files: ["src/routes/**/*.{ts,tsx}"],
    rules: {
      // Route files export a route: the router plugin refreshes its components itself.
      "react-refresh/only-export-components": "off",
      "no-restricted-syntax": [
        "error",
        {
          selector: "Property[key.name='loader']",
          message: "Routes do not fetch data: it belongs to the features (docs/ARCHITECTURE.md)."
        }
      ]
    }
  },
  {
    // Playwright tests are not React code: its fixtures call `use`, which is not the React hook.
    files: ["e2e/**/*.ts", "playwright.config.ts"],
    languageOptions: {
      globals: globals.node
    },
    rules: {
      "react-hooks/rules-of-hooks": "off"
    }
  },
  prettier
);
