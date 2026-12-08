import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const skipDirs = new Set(["node_modules", ".next", ".git", "out"]);
const keyRe = /CG-[A-Za-z0-9]{8,}/;
const publicKeyRe = /NEXT_PUBLIC_[A-Z0-9_]*COINGECKO|NEXT_PUBLIC_[A-Z0-9_]*API_KEY/;

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (skipDirs.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...await walk(full));
    else files.push(full);
  }
  return files;
}

const failures = [];
for (const file of await walk(root)) {
  const rel = path.relative(root, file);
  if (rel === ".env.local" || rel.startsWith(".env.local")) continue;
  const text = await readFile(file, "utf8").catch(() => null);
  if (text === null) continue;
  if (keyRe.test(text)) failures.push(`${rel}: CoinGecko key material`);
  if (publicKeyRe.test(text)) failures.push(`${rel}: public env for an API key`);
  const clientFile = /^\s*["']use client["'];?/m.test(text);
  if (clientFile) {
    if (text.includes("COINGECKO_PRO_API_KEY") || text.includes("x-cg-pro-api-key")) {
      failures.push(`${rel}: client file references the Pro key`);
    }
    if (text.includes("JUPITER_API_KEY") || text.includes("JUPITER_FEE_ACCOUNT") || text.includes("x-api-key")) {
      failures.push(`${rel}: client file references a Jupiter secret`);
    }
    if (text.includes("lib/coingecko") || text.includes("@/lib/coingecko")) {
      failures.push(`${rel}: client file imports the CoinGecko client`);
    }
  }
}

if (failures.length > 0) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log("check:secrets ok");
