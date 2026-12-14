import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const base = 'https://kef.test/';
const files = new URL('../../src/', import.meta.url);

for (const width of [390, 1440]) {
  test('catalog to Messenger request at width ' + width, async (t) => {
    const browser = await chromium.launch({ channel: 'chrome' });
    t.after(() => browser.close());
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      reducedMotion: width === 390 ? 'reduce' : 'no-preference',
    });
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => {
      const url = route.request().url();
      if (url.startsWith('https://cdn.zochil.shop/')) {
        return route.fulfill({ path: fileURLToPath(new URL('images/winter.webp', files)) });
      }
      if (!url.startsWith(base)) return route.abort();
      const path = fileURLToPath(new URL(url.slice(base.length) || 'index.html', files));
      return route.fulfill({ path });
    });
    await page.goto(base);
    await page.waitForSelector('#featuredGrid .product-card');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    assert.equal(await page.locator('#cartCount').isVisible(), false);
    const motion = await page.locator('.hero-media').evaluate(el => getComputedStyle(el).animationName);
    assert.equal(motion, width === 390 ? 'none' : 'heroZoom');
    const first = await page.locator('#productGrid .product-card').first().elementHandle();
    await page.click('#loadMore');
    assert.equal(await first.evaluate(el => el.isConnected), true);
    assert.equal(await page.locator('#productGrid .product-card').count(), 24);
    await page.fill('#searchInput', 'unmatched-0000');
    assert.equal(await page.isVisible('#emptyState'), true);
    await page.fill('#searchInput', 'Oversized Plaid');
    await page.locator('#productGrid .product-card').first().click();
    const thumb = page.locator('#modalThumbs img').nth(1);
    const nextImage = await thumb.getAttribute('src');
    await thumb.click();
    await page.waitForFunction(src => document.querySelector('#modalMainImg').src === src, nextImage);
    await page.waitForSelector('.gallery-outgoing', { state: 'detached' });
    await page.click('[data-value="M"]');
    await page.click('#addToCartBtn');
    await page.click('#cartItems [data-act="inc"]');
    assert.equal(await page.textContent('#cartTotal'), '210,000₮');
    await page.reload();
    await page.click('#cartButton');
    await page.click('#checkoutBtn');
    assert.equal(await page.textContent('#orderTotal'), '216,000₮');
    await page.click('#checkoutForm button[type=submit]');
    assert.equal(await page.locator('.field.invalid').count(), 3);
    await page.fill('#coName', 'Туршилт');
    await page.fill('#coPhone', '00000000');
    await page.fill('#coAddress', 'Туршилтын хаяг');
    await page.fill('#coNote', 'Тэмдэглэл');
    await page.selectOption('#deliveryMethod', '2');
    assert.equal(await page.textContent('#deliveryFee'), 'Лавлах');
    await page.click('#checkoutForm button[type=submit]');
    assert.doesNotMatch(await page.inputValue('#requestText'), /Нийт:/);
    await page.click('#editRequest');
    await page.selectOption('#deliveryMethod', '1');
    assert.equal(await page.isVisible('#coAddress'), false);
    assert.equal(await page.textContent('#orderTotal'), '210,000₮');
    await page.click('#checkoutForm button[type=submit]');
    const pickup = await page.inputValue('#requestText');
    assert.match(pickup, /M · × 2/);
    assert.match(pickup, /Тэмдэглэл/);
    assert.doesNotMatch(pickup, /Туршилтын хаяг/);
    await page.click('#editRequest');
    await page.selectOption('#deliveryMethod', '0');
    await page.click('#checkoutForm button[type=submit]');
    const delivery = await page.inputValue('#requestText');
    assert.match(delivery, /Нийт: 216,000₮/);
    assert.match(delivery, /Туршилтын хаяг/);
    assert.equal(await page.getAttribute('.checkout-actions a', 'href'), 'https://m.me/kefclothingofficial');
    assert.equal(await page.locator('#checkoutModal').evaluate(el => el.scrollWidth <= el.clientWidth), true);
    await page.click('#checkoutClose');
    assert.doesNotMatch(await page.evaluate(() => JSON.stringify(localStorage)), /Туршилт/);
    await page.click('#cartButton');
    await page.click('[data-act=remove]');
    assert.equal(await page.isDisabled('#checkoutBtn'), true);
    assert.deepEqual(errors, []);
  });
}
