#!/usr/bin/env node
/* Build: validate catalog, copy src/ into dist/, write build metadata. */
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { execFileSync } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = join(root, 'src');
const distDir = join(root, 'dist');

if (!existsSync(srcDir)) {
  console.error('src/ not found');
  process.exit(1);
}

// 1. Validate
execFileSync(process.execPath, [join(root, 'scripts', 'validate.mjs')], { stdio: 'inherit' });

// 2. Clean + copy
rmSync(distDir, { recursive: true, force: true });
mkdirSync(distDir, { recursive: true });
cpSync(srcDir, distDir, { recursive: true });

// 3. Build metadata
const catalog = JSON.parse(readFileSync(join(distDir, 'data', 'catalog.json'), 'utf8'));
const info = {
  name: 'kef-clothing-website',
  builtAt: new Date().toISOString(),
  products: catalog.products.length,
  categories: catalog.categories.length,
};
writeFileSync(join(distDir, 'build-info.json'), JSON.stringify(info, null, 2));

console.log(`built dist/ — ${info.products} products, ${info.categories} categories`);
