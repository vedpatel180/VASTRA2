import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { SEED_PRODUCTS } from './seed.ts';

test('every seeded product has a unique primary image that exists in public/images', () => {
  const seenImages = new Map<string, string>();
  const seenIds = new Set<string>();
  const seenSlugs = new Set<string>();
  const seenSkus = new Set<string>();

  for (const product of SEED_PRODUCTS) {
    assert.ok(!seenIds.has(product.id), `Duplicate product id: ${product.id}`);
    seenIds.add(product.id);

    assert.ok(!seenSlugs.has(product.slug), `Duplicate product slug: ${product.slug}`);
    seenSlugs.add(product.slug);

    assert.ok(!seenSkus.has(product.sku), `Duplicate product sku: ${product.sku}`);
    seenSkus.add(product.sku);

    assert.ok(product.images.length >= 1, `Missing image on product ${product.id}`);
    const primaryImage = product.images[0];
    assert.ok(
      !seenImages.has(primaryImage),
      `Duplicate primary image "${primaryImage}" shared by ${seenImages.get(primaryImage)} and ${product.id}`,
    );
    seenImages.set(primaryImage, product.id);

    const diskPath = path.resolve(process.cwd(), 'public', primaryImage.replace(/^\//, ''));
    assert.ok(fs.existsSync(diskPath), `Missing image asset on disk: ${diskPath}`);
  }
});

test('catalog includes all expected categories with active products', () => {
  const counts = new Map<string, number>();
  for (const product of SEED_PRODUCTS) {
    if (!product.active) continue;
    counts.set(product.category, (counts.get(product.category) ?? 0) + 1);
  }
  for (const cat of [
    'Outerwear',
    'Shirts',
    'Dresses',
    'Tailoring',
    'Trousers',
    'Knitwear',
    'Accessories',
    'Footwear',
  ]) {
    assert.ok((counts.get(cat) ?? 0) >= 1, `Category "${cat}" has no active products`);
  }
  assert.ok(SEED_PRODUCTS.length >= 19, `Expected expanded catalog, got ${SEED_PRODUCTS.length}`);
});
