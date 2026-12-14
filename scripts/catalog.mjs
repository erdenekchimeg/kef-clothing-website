import { readFile, writeFile, mkdir } from 'node:fs/promises';

const file = new URL('../src/data/catalog.json', import.meta.url);
const catalog = JSON.parse(await readFile(file, 'utf8'));

async function readPage(page) {
  const response = await fetch('https://kef.mn/products?page=' + page, {
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error('Catalog page ' + page + ': ' + response.status);
  const html = await response.text();
  const match = html.match(/<script[^>]+id="__NEXT_DATA__"[^>]*>([^<]+)<\/script>/);
  if (!match) throw new Error('Missing product data on page ' + page);
  const data = JSON.parse(match[1]).props.pageProps;
  if (Number(data.page) !== page || data.shop.name !== catalog.shop.name) {
    throw new Error('Unexpected shop or page');
  }
  return data;
}

function productRow(p) {
  const images = JSON.parse(p.images || '[]').map(({ url }) => url).filter(Boolean);
  if (!images.length && p.image) images.push(p.image);
  const price = Number(p.price);
  const sale = p.sale_price == null ? null : Number(p.sale_price);
  if (!p.name?.trim() || !Number.isSafeInteger(p.id) || !images.length ||
      !Number.isFinite(price) || price <= 0 ||
      (sale !== null && (!Number.isFinite(sale) || sale <= 0))) {
    throw new Error('Invalid product ' + p.id);
  }
  return {
    id: p.id,
    name: p.name.trim(),
    price,
    sale_price: sale,
    stock: Number(p.total_stock ?? p.stock),
    image: images[0],
    images,
    short_description: (p.short_description || '').trim(),
    options: (p.all_options || []).map(({ title, values }) => ({ title, values })),
    category_ids: p.category_ids?.length ? p.category_ids : p.category_id ? [p.category_id] : [],
    featured: Boolean(p.featured),
  };
}

if (process.argv.includes('--sync')) {
  const first = await readPage(1);
  if (!first.products.length || !first.categories.length) throw new Error('Empty catalog');
  const pages = Math.ceil(first.totalCount / first.products.length);
  const products = first.products.map(productRow);
  for (let page = 2; page <= pages; page++) {
    const next = await readPage(page);
    products.push(...next.products.map(productRow));
  }
  if (products.length !== Number(first.totalCount) || new Set(products.map(p => p.id)).size !== products.length) {
    throw new Error('Incomplete or duplicate product list. Try again.');
  }
  catalog.categories = first.categories.map(({ id, name, image, is_featured }) => ({
    id, name: name.trim(), image: image || null, is_featured,
  }));
  catalog.products = products;
  await writeFile(file, JSON.stringify(catalog, null, 2) + '\n');
}

function csvCell(value) {
  const text = String(value ?? '').replace(/^[=+@-]/, "'$&");
  return '"' + text.replaceAll('"', '""') + '"';
}

const directory = new URL('../imports/', import.meta.url);
await mkdir(directory, { recursive: true });
async function exportCsv(name, rows) {
  const content = rows.map(row => row.map(csvCell).join(',')).join('\n');
  await writeFile(new URL(name + '.csv', directory), '\uFEFF' + content + '\n');
}

const categories = new Map(catalog.categories.map(c => [c.id, c.name]));
await exportCsv('categories', [
  ['code', 'name'],
  ...catalog.categories.map(c => ['KEF-C' + c.id, c.name]),
]);
await exportCsv('products', [
  ['code', 'name', 'unitPrice', 'categoryName', 'salePrice', 'categoryIds', 'image'],
  ...catalog.products.map(p => [
    'KEF-' + p.id, p.name, p.price,
    categories.get(p.category_ids.find(id => categories.has(id))) || '',
    p.sale_price, p.category_ids.join('|'), p.image,
  ]),
]);
