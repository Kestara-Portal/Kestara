#!/usr/bin/env node
/**
 * Writes the linked Supabase project's credentials into a local env file.
 *
 * This exists so a teammate never has to receive `.env.local` from someone else:
 * they join the Supabase project, run this once, and every value lands on their
 * own disk. Nothing secret is ever committed, copied into chat, or shared as an
 * attachment.
 *
 * Requires the Supabase CLI to be logged in (`supabase login`) and the project
 * to be linked (`supabase link`), which the repository already tracks in
 * `supabase/.temp/linked-project.json`.
 *
 * Usage:
 *   npm run env:pull             write into .env.local
 *   npm run env:pull -- --dry-run   show which keys would change, write nothing
 *   node scripts/pull-env.mjs --out .env.local.test
 *
 * Values are never printed, only their names and a masked tail.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const CLI = require.resolve("supabase/dist/supabase.js");

const ROOT = path.resolve(import.meta.dirname, "..");
const LINKED = path.join(ROOT, "supabase", ".temp", "linked-project.json");
const TEMPLATE = path.join(ROOT, ".env.example");

function arg(name, fallback = null) {
  const index = process.argv.indexOf(name);
  return index === -1 ? fallback : process.argv[index + 1];
}

const dryRun = process.argv.includes("--dry-run");
const outFile = path.resolve(ROOT, arg("--out", ".env.local"));

function projectRef() {
  if (process.env.SUPABASE_PROJECT_REF) return process.env.SUPABASE_PROJECT_REF;
  if (!existsSync(LINKED)) {
    throw new Error("No linked project. Run `npx supabase link` first, or pass --project-ref.");
  }
  return JSON.parse(readFileSync(LINKED, "utf8")).ref;
}

const ref = arg("--project-ref", null) ?? projectRef();

function apiKeys() {
  const raw = execFileSync(
    process.execPath,
    [CLI, "projects", "api-keys", "--project-ref", ref, "-o", "json"],
    { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
  );
  const parsed = JSON.parse(raw);
  return Array.isArray(parsed) ? parsed : parsed.api_keys ?? [];
}

const keys = apiKeys();
const publishable = keys.find((k) => k.type === "publishable") ?? keys.find((k) => k.name === "anon");
// Prefer the legacy service_role JWT: it is what the database grants and the
// running deployment are set up for, so a teammate's env matches everyone
// else's. Fall back to the newer secret key when a project only issues those.
const secret = keys.find((k) => k.name === "service_role") ?? keys.find((k) => k.type === "secret");

if (!publishable?.api_key || !secret?.api_key) {
  throw new Error("The project returned no publishable or secret key. Check `supabase login` and project access.");
}

const values = {
  NEXT_PUBLIC_SUPABASE_URL: `https://${ref}.supabase.co`,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: publishable.api_key,
  SUPABASE_SECRET_KEY: secret.api_key,
};

const base = existsSync(outFile) ? readFileSync(outFile, "utf8") : existsSync(TEMPLATE) ? readFileSync(TEMPLATE, "utf8") : "";
let text = base;
const changed = [];

for (const [name, value] of Object.entries(values)) {
  const line = `${name}="${value}"`;
  const pattern = new RegExp(`^${name}=.*$`, "m");
  if (pattern.test(text)) {
    const current = text.match(pattern)[0];
    if (current === line) continue;
    text = text.replace(pattern, line);
  } else {
    text = `${text.replace(/\s*$/, "")}\n${line}\n`;
  }
  changed.push(`${name} (…${value.slice(-4)})`);
}

if (changed.length === 0) {
  console.log(`Nothing to do: ${path.relative(ROOT, outFile)} already matches project ${ref}.`);
  process.exit(0);
}

if (dryRun) {
  console.log(`Would update ${path.relative(ROOT, outFile)} for project ${ref}:`);
  for (const item of changed) console.log(`  ${item}`);
  process.exit(0);
}

writeFileSync(outFile, text, "utf8");
console.log(`Updated ${path.relative(ROOT, outFile)} for project ${ref}:`);
for (const item of changed) console.log(`  ${item}`);
console.log("Keys are local only and stay git-ignored. Never commit this file.");
