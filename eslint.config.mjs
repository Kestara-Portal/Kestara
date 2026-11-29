import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

/**
 * Module boundaries.
 *
 * Dependency direction is app -> features -> components/lib. A feature is a
 * module with a public surface: `@/features/<name>` is its client-safe entry and
 * `@/features/<name>/server` adds the server-only modules. Everything else under
 * a feature directory is private to that feature.
 */
const FEATURE_ENTRY_ONLY =
  "Import a feature through its public entry: @/features/<name> (client-safe) or @/features/<name>/server. Reaching into its internals breaks encapsulation.";
const NO_UPWARD_IMPORT =
  "Dependency direction is app -> features -> components/lib. features, components and lib must not import @/app.";
const BASE_LAYER_IS_DOMAIN_FREE =
  "lib/ and components/ are the base layers and must not import @/features or @/app. Move domain-aware code into the owning feature.";

const featureEntryOnly = [
  {
    group: ["@/features/*/*", "@/features/*/*/*", "!@/features/*/server"],
    message: FEATURE_ENTRY_ONLY,
  },
];

const noUpward = [{ group: ["@/app", "@/app/*", "@/app/**"], message: NO_UPWARD_IMPORT }];

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
  {
    files: ["app/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", { patterns: featureEntryOnly }],
    },
  },
  {
    files: ["features/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [...noUpward, ...featureEntryOnly] }],
    },
  },
  {
    files: ["lib/**/*.{ts,tsx}", "components/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/features", "@/features/*", "@/features/**"],
              message: BASE_LAYER_IS_DOMAIN_FREE,
            },
            ...noUpward,
          ],
        },
      ],
    },
  },
]);

export default eslintConfig;
