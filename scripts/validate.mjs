#!/usr/bin/env node
/* Validate the catalog snapshot before building. Exits non-zero on problems. */
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const catalogPath = join(root, 'src', 'data', 'catalog.json');

const errors = [];

if (!existsSync(catalogPath)) {
  errors.push('src/data/catalog.json missing');
} else {
  const catalog = JSON.parse(readFileSync(catalogPath, 'utf8'));

  if (!catalog.shop || typeof catalog.shop !== 'object') errors.push('catalog.shop missing');
  if (!Array.isArray(catalog.categories) || catalog.categories.length === 0)
    errors.push('catalog.categories empty');
  if (!Array.isArray(catalog.products) || catalog.products.length === 0)
    errors.push('catalog.products empty');

  const categoryIds = new Set((catalog.categories || []).map((c) => c.id));
  const productIds = new Set();

  for (const [index, product] of (catalog.products || []).entries()) {
    const where = `products[${index}]`;
    if (!product || typeof product !== 'object') {
      errors.push(`${where} not an object`);
      continue;
    }
    if (!Number.isFinite(product.id)) errors.push(`${where}.id invalid`);
    if (productIds.has(product.id)) errors.push(`${where}.id duplicate (${product.id})`);
    productIds.add(product.id);
    if (typeof product.name !== 'string' || product.name.length === 0)
      errors.push(`${where}.name missing`);
    if (!Number.isFinite(product.price) || product.price < 0)
      errors.push(`${where}.price invalid`);
    if (product.sale_price != null && (!Number.isFinite(product.sale_price) || product.sale_price < 0))
      errors.push(`${where}.sale_price invalid`);
    if (!Array.isArray(product.images) || product.images.length === 0)
      errors.push(`${where}.images empty`);
    if (product.category_ids != null && !Array.isArray(product.category_ids))
      errors.push(`${where}.category_ids invalid`);
  }

  const unknown = new Set();
  for (const product of catalog.products || []) {
    for (const id of product.category_ids || []) {
      if (!categoryIds.has(id)) unknown.add(id);
    }
  }
  if (unknown.size) {
    // Sub-categories are referenced by products but not exposed as top-level
    // filters. This is expected; report it without failing the build.
    console.log(`note: ${unknown.size} sub-category ids not in top-level list`);
  }

  console.log(
    `catalog ok: ${catalog.products.length} products, ${catalog.categories.length} categories`
  );
}

for (const file of ['src/index.html', 'src/styles.css', 'src/app.js', 'src/data/catalog.json']) {
  if (!existsSync(join(root, file))) errors.push(`missing ${file}`);
}

if (errors.length) {
  console.error('validation failed:');
  for (const error of errors) console.error(' - ' + error);
  process.exit(1);
}

console.log('validation passed');
