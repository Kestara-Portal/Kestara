import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Static guard for the module boundaries declared in `eslint.config.mjs`.
 *
 * ESLint cannot see relative imports, and it cannot tell which feature a
 * relative path escapes into. This test resolves every import to a real file and
 * then checks the resulting dependency graph:
 *
 *   app -> features -> components/lib
 *
 * A feature is a module with a public surface: `features/<name>/index.ts`
 * (client safe) and `features/<name>/server.ts` (adds server-only modules).
 * Everything else inside a feature directory is private to it.
 */

const ROOT = process.cwd();
const LAYERS = ["app", "features", "components", "lib"];
const SOURCE = /\.(ts|tsx)$/;
const SKIP = new Set(["node_modules", ".next", ".git"]);

const IMPORT_PATTERNS = [
  /\bfrom\s+["']([^"']+)["']/g,
  /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g,
  /\brequire\s*\(\s*["']([^"']+)["']\s*\)/g,
];

type Import = { file: string; spec: string; target: string };

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    if (SKIP.has(entry)) continue;
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else if (SOURCE.test(entry)) out.push(full);
  }
  return out;
}

function resolveFile(base: string): string | null {
  const candidates = [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts"), path.join(base, "index.tsx")];
  for (const candidate of candidates) {
    try {
      if (statSync(candidate).isFile()) return candidate;
    } catch {
      continue;
    }
  }
  return null;
}

function resolveSpecifier(spec: string, fromFile: string): string | null {
  let base: string;
  if (spec.startsWith("@/")) base = path.join(ROOT, spec.slice(2));
  else if (spec.startsWith(".")) base = path.resolve(path.dirname(fromFile), spec);
  else return null;
  return resolveFile(base);
}

function rel(file: string): string {
  return path.relative(ROOT, file).split(path.sep).join("/");
}

function collectImports(): Import[] {
  const imports: Import[] = [];
  for (const layer of LAYERS) {
    let files: string[];
    try {
      files = walk(path.join(ROOT, layer));
    } catch {
      continue;
    }
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      for (const pattern of IMPORT_PATTERNS) {
        for (const match of text.matchAll(pattern)) {
          const target = resolveSpecifier(match[1], file);
          if (target) imports.push({ file: rel(file), spec: match[1], target: rel(target) });
        }
      }
    }
  }
  return imports;
}

const IMPORTS = collectImports();

function featureOf(file: string): string | null {
  const parts = file.split("/");
  return parts[0] === "features" && parts.length > 1 ? parts[1] : null;
}

function isPublicFeatureEntry(file: string): boolean {
  const parts = file.split("/");
  if (parts[0] !== "features" || parts.length !== 3) return false;
  return parts[2] === "index.ts" || parts[2] === "server.ts";
}

describe("architecture boundaries", () => {
  it("scans the source tree", () => {
    expect(IMPORTS.length).toBeGreaterThan(200);
  });

  it("keeps lib/ and components/ free of feature and app imports", () => {
    const violations = IMPORTS.filter(
      ({ file, target }) =>
        (file.startsWith("lib/") || file.startsWith("components/")) &&
        (target.startsWith("features/") || target.startsWith("app/")),
    ).map(({ file, spec, target }) => `${file} -> ${spec} (${target})`);

    expect(violations).toEqual([]);
  });

  it("keeps features/ from importing app/", () => {
    const violations = IMPORTS.filter(
      ({ file, target }) => file.startsWith("features/") && target.startsWith("app/"),
    ).map(({ file, spec }) => `${file} -> ${spec}`);

    expect(violations).toEqual([]);
  });

  it("sends every cross-feature import through a public entry", () => {
    const violations = IMPORTS.filter(({ file, target }) => {
      const from = featureOf(file);
      const to = featureOf(target);
      if (!from || !to || from === to) return false;
      return !isPublicFeatureEntry(target);
    }).map(({ file, spec, target }) => `${file} -> ${spec} (${target})`);

    expect(violations).toEqual([]);
  });

  it("keeps a feature's own internals relative, never through its own entry", () => {
    const violations = IMPORTS.filter(({ file, spec }) => {
      const own = featureOf(file);
      return own !== null && spec.startsWith(`@/features/${own}`);
    }).map(({ file, spec }) => `${file} -> ${spec}`);

    expect(violations).toEqual([]);
  });

  it("lets app/ use only public feature entries", () => {
    const violations = IMPORTS.filter(({ file, target }) => {
      if (!file.startsWith("app/") || !target.startsWith("features/")) return false;
      return !isPublicFeatureEntry(target);
    }).map(({ file, spec, target }) => `${file} -> ${spec} (${target})`);

    expect(violations).toEqual([]);
  });

  it("has no circular dependencies between features", () => {
    const edges = new Map<string, Set<string>>();
    for (const { file, target } of IMPORTS) {
      const from = featureOf(file);
      const to = featureOf(target);
      if (!from || !to || from === to) continue;
      if (!edges.has(from)) edges.set(from, new Set());
      edges.get(from)!.add(to);
    }

    const cycles: string[] = [];
    const state = new Map<string, "visiting" | "done">();

    const visit = (node: string, trail: string[]) => {
      if (state.get(node) === "done") return;
      if (state.get(node) === "visiting") {
        cycles.push([...trail.slice(trail.indexOf(node)), node].join(" -> "));
        return;
      }
      state.set(node, "visiting");
      for (const next of edges.get(node) ?? []) visit(next, [...trail, node]);
      state.set(node, "done");
    };

    for (const node of edges.keys()) visit(node, []);

    expect(cycles).toEqual([]);
  });
});
