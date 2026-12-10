#!/usr/bin/env node
/**
 * Encoding CI Guard
 * Traži tipične mojibake znakove koji se javljaju kada se UTF-8 pogrešno tumači
 * kao Latin-1/Windows-1252 (npr. "Ã©" umesto "é", "â€œ" umesto "").
 *
 * Izlazni kod: 0 = OK, 1 = pronađeno
 */

import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, extname, relative } from "node:path";

const ROOT = process.cwd();
const EXCLUDE_DIRS = new Set([
  "node_modules",
  ".next",
  ".git",
  "dist",
  "build",
  "coverage",
  ".turbo",
  "data",
]);
const EXCLUDE_FILES = new Set([
  "package-lock.json",
  "pnpm-lock.yaml",
  "yarn.lock",
  "check-encoding.mjs", // isključi samu sebe (sadrži pattern-e u komentarima)
]);
const TEXT_EXTS = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".json",
  ".md",
  ".mdx",
  ".css",
  ".scss",
  ".html",
  ".txt",
  ".yml",
  ".yaml",
  ".toml",
  ".ini",
  ".cfg",
  ".conf",
  ".sql",
  ".sh",
  ".mjs",
  ".cjs",
]);

// Regex za tipične mojibake sekvence (UTF-8 pročitan kao Latin-1/CP1252)
const MOJIBAKE_PATTERNS = [
  // UTF-8 dvobajtni -> dva Latin-1 znaka
  /Ã[¡-¿]/g,        // U+00C0-U+00FF (latinično proširenje)
  /Å[¡-ž]/g,        // U+0100-U+017F (latinično proširenje A)
  /Ä[¡-Ï]/g,        // U+00C4-U+00CF
  /â€/g,            // U+201C (") -> â€œ, U+201D (") -> â€", U+2018 (') -> â€˜, U+2019 (') -> â€™
  /â€™/g,           // U+2019 (')
  /â€œ/g,           // U+201C (")
  /â€/g,            // U+201D (")
  /â€"/g,           // U+2013 (–) -> â€", U+2014 (—) -> â€"
  /â€¢/g,           // U+2022 (•)
  /â€¦/g,           // U+2026 (…)
  /â„¢/g,           // U+2122 (™)
  /Å¡/g,            // U+0161 (š)
  /Å¾/g,            // U+017E (ž)
  /Ä/g,             // U+010C (Č), U+0106 (Ć), U+0110 (Đ)
  /Ð/g,             // U+0110 (Đ) - pažnja: može biti legitimno u nekim jezicima
  /Â/g,             // U+00C0-U+00FF prefix
];

function walk(dir) {
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!EXCLUDE_DIRS.has(entry.name) && !entry.name.startsWith(".")) {
        files.push(...walk(full));
      }
    } else if (entry.isFile()) {
      if (!EXCLUDE_FILES.has(entry.name) && TEXT_EXTS.has(extname(entry.name).toLowerCase())) {
        files.push(full);
      }
    }
  }
  return files;
}

function checkFile(file) {
  const content = readFileSync(file, "utf8");
  const lines = content.split("\n");
  const issues = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    for (const pattern of MOJIBAKE_PATTERNS) {
      let match;
      pattern.lastIndex = 0;
      while ((match = pattern.exec(line)) !== null) {
        issues.push({
          line: i + 1,
          col: match.index + 1,
          match: match[0],
          context: line.trim().slice(0, 120),
        });
      }
    }
  }
  return issues;
}

function main() {
  const files = walk(ROOT);
  let totalIssues = 0;

  for (const file of files) {
    const issues = checkFile(file);
    if (issues.length > 0) {
      const rel = relative(ROOT, file);
      console.error(`\n📄 ${rel}`);
      for (const issue of issues) {
        console.error(`  ${issue.line}:${issue.col} -> "${issue.match}"  ${issue.context}`);
        totalIssues++;
      }
    }
  }

  if (totalIssues > 0) {
    console.error(`\n❌ Encoding guard failed: ${totalIssues} mojibake pattern(s) found.`);
    console.error("   Ovo obicno znaci da je fajl sacuvan u pogresnom encoding-u (nije UTF-8).");
    process.exit(1);
  } else {
    console.log("✅ Encoding guard passed: no mojibake patterns detected.");
    process.exit(0);
  }
}

main();