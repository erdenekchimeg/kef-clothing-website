/* KEF CLOTHING storefront — vanilla ES module.
 * Data comes from data/catalog.json (snapshot of the live kef.mn catalog).
 */

const CART_KEY = 'kef_cart_v1';
const CURRENCY = '₮';

const state = {
  shop: null,
  products: [],
  categories: [],
  activeCategory: 'all',
  query: '',
  shown: 12,
};

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const PLACEHOLDER =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800"><rect width="600" height="800" fill="#e7e2d7"/><text x="50%" y="50%" font-family="sans-serif" font-size="42" fill="#a89f8f" text-anchor="middle">KEF</text></svg>'
  );

function money(value) {
  return new Intl.NumberFormat('en-US').format(Math.round(Number(value) || 0)) + CURRENCY;
}

function esc(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function imgOf(product) {
  if (Array.isArray(product.images) && product.images.length) return product.images[0];
  return product.image || PLACEHOLDER;
}

function effectivePrice(product) {
  return product.sale_price && product.sale_price < product.price ? product.sale_price : product.price;
}

function priceMarkup(product) {
  const hasSale = product.sale_price && product.sale_price < product.price;
  if (!hasSale) return `<span class="now">${money(product.price)}</span>`;
  const off = Math.round((1 - product.sale_price / product.price) * 100);
  return `<span class="now">${money(product.sale_price)}</span><span class="was">${money(product.price)}</span><span class="off">-${off}%</span>`;
}

/* ---------------- Cart ---------------- */
function readCart() {
  try {
    const raw = localStorage.getItem(CART_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((item) => {
      const product = state.products.find(p => p.id === item?.id);
      if (!product?.stock || !Number.isSafeInteger(item.qty) || item.qty <= 0) return [];
      return [{ ...item, name: product.name, image: imgOf(product), price: effectivePrice(product) }];
    });
  } catch {
    return [];
  }
}

function writeCart(cart) {
  localStorage.setItem(CART_KEY, JSON.stringify(cart));
  renderCart();
  updateCartCount();
}

function addToCart(product, options, qty) {
  const cart = readCart();
  if (cart.filter(item => item.id === product.id).reduce((sum, item) => sum + item.qty, qty) > product.stock) {
    toast('Үлдэгдлээс олон ширхэг сонгосон байна.');
    return false;
  }
  const optionKey = Object.entries(options)
    .map(([k, v]) => `${k}:${v}`)
    .join('|');
  const key = `${product.id}|${optionKey}`;
  const existing = cart.find((item) => item.key === key);
  if (existing) {
    existing.qty += qty;
  } else {
    cart.push({
      key,
      id: product.id,
      name: product.name,
      price: effectivePrice(product),
      image: imgOf(product),
      options,
      qty,
    });
  }
  writeCart(cart);
  toast('Сагсанд нэмэгдлээ');
  return true;
}

function cartCount(cart = readCart()) {
  return cart.reduce((sum, item) => sum + item.qty, 0);
}

function cartTotal(cart = readCart()) {
  return cart.reduce((sum, item) => sum + item.price * item.qty, 0);
}

function updateCartCount() {
  const count = cartCount();
  const badge = $('#cartCount');
  badge.textContent = String(count);
  badge.hidden = count === 0;
}

function changeQty(key, delta) {
  const cart = readCart();
  const item = cart.find((entry) => entry.key === key);
  if (!item) return;
  const stock = state.products.find(p => p.id === item.id).stock;
  const count = cart.filter(row => row.id === item.id).reduce((sum, row) => sum + row.qty, 0);
  if (delta > 0 && count >= stock) return toast('Үлдэгдэл хүрэлцэхгүй байна.');
  item.qty += delta;
  const next = item.qty <= 0 ? cart.filter((entry) => entry.key !== key) : cart;
  writeCart(next);
}

function removeItem(key) {
  writeCart(readCart().filter((entry) => entry.key !== key));
}

function renderCart() {
  const cart = readCart();
  const container = $('#cartItems');
  const totalEl = $('#cartTotal');
  const checkoutBtn = $('#checkoutBtn');

  if (!cart.length) {
    container.innerHTML = '<p class="cart-empty">Таны сагс хоосон байна.<br />Коллекцоос өөрийн дуртай загвараа сонгоорой.</p>';
    totalEl.textContent = money(0);
    checkoutBtn.disabled = true;
    return;
  }

  container.innerHTML = cart
    .map((item) => {
      const variant = Object.entries(item.options || {})
        .map(([k, v]) => `${esc(k)}: ${esc(v)}`)
        .join(' · ');
      return `
        <div class="cart-item" data-key="${esc(item.key)}">
          <img src="${esc(item.image)}" alt="${esc(item.name)}" loading="lazy" />
          <div class="cart-item-info">
            <span class="cart-item-name">${esc(item.name)}</span>
            ${variant ? `<span class="cart-item-variant">${variant}</span>` : ''}
            <div class="qty" data-key="${esc(item.key)}">
              <button type="button" data-act="dec" aria-label="Хасах">−</button>
              <span>${item.qty}</span>
              <button type="button" data-act="inc" aria-label="Нэмэх">+</button>
            </div>
          </div>
          <div>
            <div class="cart-item-price">${money(item.price * item.qty)}</div>
            <button type="button" class="cart-item-remove" data-act="remove">Устгах</button>
          </div>
        </div>`;
    })
    .join('');

  totalEl.textContent = money(cartTotal(cart));
  checkoutBtn.disabled = false;

  $$('.qty', container).forEach((qtyEl) => {
    qtyEl.addEventListener('click', (event) => {
      const btn = event.target.closest('button');
      if (!btn) return;
      const key = qtyEl.dataset.key;
      if (btn.dataset.act === 'inc') changeQty(key, 1);
      if (btn.dataset.act === 'dec') changeQty(key, -1);
    });
  });

  $$('[data-act="remove"]', container).forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.closest('.cart-item')?.dataset.key;
      if (key) removeItem(key);
    });
  });
}

/* ---------------- Drawers / modals ---------------- */
function openLayer(overlay, panel) {
  overlay.classList.add('open');
  panel.classList.add('open');
  panel.scrollTop = 0;
  panel.setAttribute('aria-hidden', 'false');
  document.body.classList.add('no-scroll');
}

function closeLayer(overlay, panel) {
  overlay.classList.remove('open');
  panel.classList.remove('open');
  panel.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('no-scroll');
}

function bindLayer(overlayId, panelId, closeId) {
  const overlay = $(overlayId);
  const panel = $(panelId);
  const close = $(closeId);
  const closeFn = () => {
    closeLayer(overlay, panel);
    if (panelId === '#checkoutModal') {
      const transitions = panel.getAnimations().map(animation => animation.finished);
      Promise.allSettled(transitions).then(() => {
        if (!panel.classList.contains('open')) $('#checkoutBody').replaceChildren();
      });
    }
  };
  overlay.addEventListener('click', closeFn);
  close.addEventListener('click', closeFn);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && panel.classList.contains('open')) closeFn();
  });
  return { open: () => openLayer(overlay, panel), close: closeFn };
}

/* ---------------- Product card ---------------- */
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const revealObserver = 'IntersectionObserver' in window
  ? new IntersectionObserver((entries, observer) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.replace('reveal-pending', 'reveal');
        observer.unobserve(entry.target);
      }
    }, { rootMargin: '0px 0px 40px' })
  : null;

function revealOnScroll(elements) {
  if (reducedMotion.matches || !revealObserver) return;
  elements.forEach(element => {
    element.classList.add('reveal-pending');
    revealObserver.observe(element);
  });
}

function cardMarkup(product) {
  const hasSale = product.sale_price && product.sale_price < product.price;
  const thumbnail = (url) => url.replace(/(?<!_t500)\.jpg$/i, '_t500.jpg');
  const second = product.images[1];
  return `
    <button class="product-card" type="button" data-id="${product.id}" aria-label="${esc(product.name)}">
      <div class="card-media">
        ${!product.stock ? '<span class="badge">Дууссан</span>' : hasSale ? '<span class="badge sale">Хямдрал</span>' : ''}
        <img class="img-primary" src="${esc(thumbnail(imgOf(product)))}" data-original="${esc(imgOf(product))}" alt="${esc(product.name)}" loading="lazy" />
        ${second ? `<img class="img-secondary" src="${esc(thumbnail(second))}" data-original="${esc(second)}" alt="" loading="lazy" />` : ''}
        <span class="card-quick">Түргэн үзэх</span>
      </div>
      <div class="card-info">
        <span class="card-name">${esc(product.name)}</span>
        <span class="card-price">${priceMarkup(product)}</span>
      </div>
    </button>`;
}

function renderFeatured() {
  const styles = new Set();
  const list = state.products.filter((product) => {
    const style = product.name.split('/')[0].trim();
    if (!product.featured || !product.stock || styles.has(style)) return false;
    styles.add(style);
    return true;
  }).slice(0, 4);
  if (!list.length) list.push(...state.products.slice(0, 4));
  $('#featuredGrid').innerHTML = list.map(cardMarkup).join('');
}

/* ---------------- Catalog ---------------- */
function categoryCount(categoryId) {
  return state.products.filter((p) => p.category_ids.includes(categoryId)).length;
}

function renderCategories() {
  const wrap = $('#categoryChips');
  const usable = state.categories.filter((cat) => categoryCount(cat.id) > 0);
  const chips = [{ id: 'all', name: 'Бүгд', count: state.products.length }].concat(
    usable.map((cat) => ({ id: String(cat.id), name: cat.name, count: categoryCount(cat.id) }))
  );

  wrap.innerHTML = chips
    .map(
      (chip) =>
        `<button class="chip" type="button" role="tab" data-cat="${chip.id}" aria-selected="${
          String(chip.id) === String(state.activeCategory)
        }">${esc(chip.name)} <span class="chip-count">${chip.count}</span></button>`
    )
    .join('');

  $$('.chip', wrap).forEach((chip) => {
    chip.classList.toggle('active', chip.dataset.cat === String(state.activeCategory));
    chip.addEventListener('click', () => {
      state.activeCategory = chip.dataset.cat;
      state.shown = 12;
      $$('.chip', wrap).forEach((c) => {
        c.classList.toggle('active', c === chip);
        c.setAttribute('aria-selected', String(c === chip));
      });
      renderGrid();
    });
  });
}

function filteredProducts() {
  let list = state.products;
  if (state.activeCategory !== 'all') {
    const id = Number(state.activeCategory);
    list = list.filter((p) => p.category_ids.includes(id));
  }
  if (state.query) {
    const q = state.query.toLowerCase();
    list = list.filter(
      (p) => p.name.toLowerCase().includes(q) || String(p.short_description || '').toLowerCase().includes(q)
    );
  }
  return list;
}

function renderGrid(append = false) {
  const list = filteredProducts();
  const grid = $('#productGrid');
  const empty = $('#emptyState');
  const loadMore = $('#loadMore');
  const resultCount = $('#resultCount');

  if (!append) {
    for (const card of grid.children) revealObserver?.unobserve(card);
    grid.replaceChildren();
  }
  const start = grid.childElementCount;
  const visible = list.slice(start, state.shown);
  grid.insertAdjacentHTML('beforeend', visible.map(cardMarkup).join(''));
  if (!state.query) revealOnScroll(Array.from(grid.children).slice(start));
  empty.hidden = list.length !== 0;
  resultCount.textContent = `${list.length} бүтээгдэхүүн`;
  loadMore.hidden = false;
  loadMore.parentElement.hidden = state.shown >= list.length;
}

/* ---------------- Product modal ---------------- */
function openProduct(product) {
  const body = $('#productModalBody');
  const images = product.images && product.images.length ? product.images : [imgOf(product)];
  const options = Array.isArray(product.options) ? product.options : [];

  body.innerHTML = `
    <div class="modal-gallery">
      <img class="modal-main-img" id="modalMainImg" src="${esc(images[0])}" alt="${esc(product.name)}" />
      <div class="modal-thumbs" id="modalThumbs">
        ${images
          .map(
            (src, i) =>
              `<img src="${esc(src)}" alt="" class="${i === 0 ? 'active' : ''}" />`
          )
          .join('')}
      </div>
    </div>
    <div class="modal-detail">
      <p class="eyebrow">KEF CLOTHING</p>
      <h2>${esc(product.name)}</h2>
      <div class="modal-price">${priceMarkup(product)}</div>
      ${
        options.length
          ? options
              .map(
                (opt, oi) => `
        <div class="option-group">
          <span class="option-label">${esc(opt.title)}</span>
          <div class="option-values" data-opt-index="${oi}" data-opt-title="${esc(opt.title)}">
            ${opt.values
              .map(
                (value, vi) =>
                  `<button type="button" class="option-value ${
                    vi === 0 ? 'selected' : ''
                  }" data-value="${esc(value)}">${esc(value)}</button>`
              )
              .join('')}
          </div>
        </div>`
              )
              .join('')
          : ''
      }
      ${product.short_description ? `<p class="modal-desc">${esc(product.short_description)}</p>` : '<div class="modal-desc"></div>'}
      <div class="modal-add">
        <div class="qty" id="modalQty" ${product.stock ? '' : 'hidden'}>
          <button type="button" data-act="dec" aria-label="Хасах">−</button>
          <span>1</span>
          <button type="button" data-act="inc" aria-label="Нэмэх">+</button>
        </div>
        <button type="button" class="btn btn-dark" id="addToCartBtn" ${product.stock ? '' : 'disabled'}>${product.stock ? 'Сагсанд нэмэх' : 'Дууссан'}</button>
      </div>
      <p class="stock-note">${
        Number(product.stock) > 0 ? `Үлдэгдэл: ${product.stock} ширхэг` : 'Одоогоор үлдэгдэлгүй'
      }</p>
    </div>`;

  // Gallery
  const mainImg = $('#modalMainImg');
  const thumbs = $$('#modalThumbs img');
  thumbs.forEach((thumb) => {
    thumb.addEventListener('click', async () => {
      thumbs.forEach(t => t.classList.toggle('active', t === thumb));
      try {
        await thumb.decode();
      } catch {
        toast('Зураг ачаалж чадсангүй.');
        return;
      }
      if (!thumb.isConnected || !thumb.classList.contains('active') || mainImg.src === thumb.src) return;
      if (!reducedMotion.matches) {
        const previous = mainImg.cloneNode();
        previous.removeAttribute('id');
        previous.alt = '';
        previous.classList.add('gallery-outgoing');
        mainImg.after(previous);
        const fade = previous.animate([{ opacity: 1 }, { opacity: 0 }], {
          duration: 450, easing: 'ease-in-out',
        });
        fade.finished.then(() => previous.remove(), () => previous.remove());
      }
      mainImg.src = thumb.src;
    });
  });

  // Options
  const selected = {};
  $$('.option-values').forEach((group) => {
    const title = group.dataset.optTitle;
    const first = $('.option-value.selected', group);
    if (first) selected[title] = first.dataset.value;
    group.addEventListener('click', (event) => {
      const btn = event.target.closest('.option-value');
      if (!btn) return;
      $$('.option-value', group).forEach((b) => b.classList.toggle('selected', b === btn));
      selected[title] = btn.dataset.value;
    });
  });

  // Qty
  let qty = 1;
  const qtyWrap = $('#modalQty');
  const qtyLabel = $('span', qtyWrap);
  qtyWrap.addEventListener('click', (event) => {
    const btn = event.target.closest('button');
    if (!btn) return;
    qty = btn.dataset.act === 'inc' ? Math.min(product.stock, qty + 1) : Math.max(1, qty - 1);
    qtyLabel.textContent = String(qty);
  });

  $('#addToCartBtn').addEventListener('click', () => {
    if (!addToCart(product, selected, qty)) return;
    productLayer.close();
    cartLayer.open();
  });

  productLayer.open();
}

/* ---------------- Checkout ---------------- */
function itemLabel(item) {
  const options = Object.values(item.options || {}).join(' / ');
  return [item.name, options, '× ' + item.qty].filter(Boolean).join(' · ');
}

// Published KEF delivery options. Other destinations need a quote from the shop.
const deliveryOptions = [
  { title: 'Улаанбаатар хотын бүс', fee: 6000, address: true },
  { title: 'Дэлгүүрээс авах', fee: 0, address: false },
  { title: 'Бусад байршил', fee: null, address: true },
];

function renderCheckoutForm() {
  const cart = readCart();
  const body = $('#checkoutBody');
  if (!cart.length) {
    body.innerHTML = '<div class="checkout-done"><h2>Сагс хоосон</h2><p>Эхлээд бүтээгдэхүүн сонгоно уу.</p></div>';
    return;
  }

  const rows = cart
    .map(
      (item) =>
        `<div class="row"><span>${esc(itemLabel(item))}</span><span>${money(item.price * item.qty)}</span></div>`
    )
    .join('');
  const total = cartTotal(cart);

  body.innerHTML = `
    <h2>Захиалга хийх</h2>
    <p class="lede">Захиалгаа хянаад Messenger-ээр KEF-д илгээнэ үү. Энд төлбөр авахгүй.</p>
    <form id="checkoutForm" novalidate>
      <div class="field" data-field="name">
        <label for="coName">Нэр</label>
        <input id="coName" name="name" type="text" autocomplete="name" placeholder="Таны нэр" />
        <span class="field-error">Нэрээ оруулна уу.</span>
      </div>
      <div class="field" data-field="phone">
        <label for="coPhone">Утасны дугаар</label>
        <input id="coPhone" name="phone" type="tel" autocomplete="tel" placeholder="88001234" />
        <span class="field-error">Зөв утасны дугаар оруулна уу (8 орон).</span>
      </div>
      <div class="field">
        <label for="deliveryMethod">Хүлээн авах хэлбэр</label>
        <select id="deliveryMethod">
          ${deliveryOptions.map((option, i) =>
            `<option value="${i}">${option.title} · ${option.fee === null ? 'Үнийг лавлах' : money(option.fee)}</option>`
          ).join('')}
        </select>
        <p id="deliveryHint" class="cart-hint"></p>
      </div>
      <div class="field" data-field="address">
        <label for="coAddress">Хүргэлтийн хаяг</label>
        <textarea id="coAddress" name="address" placeholder="Дүүрэг, хороо, байр, тоот"></textarea>
        <span class="field-error">Хүргэлтийн хаягаа оруулна уу.</span>
      </div>
      <div class="field">
        <label for="coNote">Нэмэлт тэмдэглэл (сонголтоор)</label>
        <textarea id="coNote" name="note" placeholder="Хэмжээ, өнгө, хүргэх цаг…"></textarea>
      </div>
      <div class="checkout-summary">
        ${rows}
        <div class="row"><span>Хүргэлт</span><span id="deliveryFee"></span></div>
        <div class="row total" aria-live="polite"><span id="totalTitle"></span><span id="orderTotal"></span></div>
      </div>
      <button class="btn btn-dark btn-block" type="submit">Захиалгаа хянах</button>
    </form>`;

  const form = $('#checkoutForm');
  const method = $('#deliveryMethod');
  const address = $('#coAddress');
  const updateDelivery = () => {
    const option = deliveryOptions[method.selectedIndex];
    address.disabled = !option.address;
    address.closest('.field').hidden = !option.address;
    $('#deliveryHint').textContent = [
      'Нисэхийн тойргоос Улаанхуаран, Зайсангаас 32-ын тойрог хүртэл.',
      state.shop.address,
      'Хүргэлтийн үнэ, хугацааг дэлгүүрээс лавлана уу.',
    ][method.selectedIndex];
    $('#deliveryFee').textContent = option.fee === null ? 'Лавлах' : money(option.fee);
    $('#totalTitle').textContent = option.fee === null ? 'Барааны дүн' : 'Нийт';
    $('#orderTotal').textContent = money(total + (option.fee ?? 0));
  };
  method.addEventListener('change', updateDelivery);
  updateDelivery();
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!validateCheckout(form)) return;
    const option = deliveryOptions[method.selectedIndex];
    const message = [
      'KEF CLOTHING — Захиалгын хүсэлт',
      ...cart.map(item => `#${item.id} ${itemLabel(item)} — ${money(item.price * item.qty)}`),
      'Барааны дүн: ' + money(total),
      option.title + ' · ' + $('#deliveryFee').textContent,
      option.fee === null ? '' : 'Нийт: ' + $('#orderTotal').textContent,
      'Нэр: ' + $('#coName').value.trim(),
      'Утас: ' + $('#coPhone').value.trim(),
      option.address ? 'Хаяг: ' + address.value.trim() : '',
      $('#coNote').value.trim(),
      'Үлдэгдэл, хүргэлт болон төлбөрийн дүнг баталгаажуулж өгнө үү.',
    ].filter(Boolean).join('\n');
    showOrderRequest(form, message);
  });
}

function validateCheckout(form) {
  const name = $('#coName');
  const phone = $('#coPhone');
  const address = $('#coAddress');
  const setValid = (input, valid) => {
    input.closest('.field').classList.toggle('invalid', !valid);
    input.setAttribute('aria-invalid', String(!valid));
  };

  setValid(name, name.value.trim().length >= 2);
  setValid(phone, /^\d{8}$/.test(phone.value.replace(/[\s-]/g, '')));
  setValid(address, address.disabled || address.value.trim().length >= 5);
  const invalid = form.querySelector('[aria-invalid="true"]');
  invalid?.focus();
  return !invalid;
}

function showOrderRequest(form, message) {
  const review = document.createElement('section');
  review.innerHTML = `
    <div class="field">
      <label for="requestText">Захиалгын хүсэлт</label>
      <textarea id="requestText" rows="10" readonly></textarea>
    </div>
    <p class="lede">Хүсэлт илгээгдээгүй байна. Текстээ хуулж, KEF-ийн Messenger чатад оруулаад илгээнэ үү. Дэлгүүрээс хариу ирсний дараа төлбөрөө хийнэ үү.</p>
    <button class="btn btn-dark btn-block" id="copyRequest" type="button">Хүсэлт хуулах</button>
    <div class="checkout-actions">
      <a class="btn btn-dark" href="https://m.me/kefclothingofficial" target="_blank" rel="noopener noreferrer">Messenger нээх ↗</a>
      <button class="btn btn-ghost" type="button" id="editRequest">Засах</button>
    </div>`;
  form.hidden = true;
  form.after(review);
  const text = $('#requestText');
  text.value = message;
  $('#checkoutModal').scrollTop = 0;
  $('#copyRequest').focus();
  $('#copyRequest').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(text.value);
      toast('Хүсэлт хуулагдлаа. Messenger-т оруулаад илгээнэ үү.');
    } catch {
      text.focus();
      text.select();
      toast('Сонгосон текстийг хуулна уу.');
    }
  });
  $('#editRequest').addEventListener('click', () => {
    review.remove();
    form.hidden = false;
    $('#coName').focus();
  });
}

/* ---------------- Toast ---------------- */
let toastTimer = 0;
function toast(message) {
  const el = $('#toast');
  el.textContent = message;
  el.classList.add('show');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.classList.remove('show'), 2600);
}

/* ---------------- Shop meta ---------------- */
function renderShopMeta() {
  const shop = state.shop || {};
  const setText = (sel, value) => {
    const el = $(sel);
    if (el && value) el.textContent = value;
  };

  setText('#contactPhone', shop.phone);
  setText('#contactAddress', shop.address);
  if (shop.phone) $('#contactPhone').href = 'tel:' + shop.phone.replace(/[^\d+]/g, '');
  if (shop.email) {
    $('#contactEmail').textContent = shop.email;
    $('#contactEmail').href = 'mailto:' + shop.email;
  }

  const links = [
    ['#fbContact', shop.facebook],
    ['#igContact', shop.instagram],
    ['#fbFooter', shop.facebook],
    ['#igFooter', shop.instagram],
  ];
  links.forEach(([sel, url]) => {
    const el = $(sel);
    if (el && url) el.href = url;
  });

  const infoGrid = $('#infoGrid');
  const cards = [
    { title: 'Хүргэлт', text: 'Хотын заасан бүсэд ' + money(deliveryOptions[0].fee) + '. Дэлгүүрээс үнэгүй авна. Хүргэлт 24–72 цагт очно.', icon: '🚚' },
    { title: 'Төлбөр', text: 'Үлдэгдэл, захиалгын дүнг KEF-ээс баталгаажуулсны дараа төлбөрийн мэдээллээ авна уу.', icon: '💳' },
    { title: 'Үйлчилгээний нөхцөл', text: shop.terms, icon: '✓' },
  ];
  infoGrid.innerHTML = cards
    .filter((card) => card.text)
    .map(
      (card) => `
      <article class="info-card">
        <span class="info-icon" aria-hidden="true">${card.icon}</span>
        <h3>${esc(card.title)}</h3>
        <p>${esc(card.text)}</p>
      </article>`
    )
    .join('');
}

/* ---------------- Init ---------------- */
let productLayer;
let cartLayer;
let checkoutLayer;

function bindNavigation() {
  const nav = $('#siteNav');
  const toggle = $('#navToggle');
  toggle.addEventListener('click', () => {
    const open = nav.classList.toggle('open');
    toggle.setAttribute('aria-expanded', String(open));
    document.body.classList.toggle('no-scroll', open);
  });
  $$('#siteNav a').forEach((link) => {
    link.addEventListener('click', () => {
      nav.classList.remove('open');
      toggle.setAttribute('aria-expanded', 'false');
      document.body.classList.remove('no-scroll');
    });
  });

  window.addEventListener('scroll', () => {
    $('#siteHeader').classList.toggle('scrolled', window.scrollY > 8);
  });
}

function bindCatalog() {
  $('#searchInput').addEventListener('input', (event) => {
    state.query = event.target.value.trim();
    state.shown = 12;
    renderGrid();
  });

  $('#loadMore').addEventListener('click', () => {
    state.shown += 12;
    renderGrid(true);
  });

  document.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return;
    const card = event.target.closest('.product-card');
    if (!(card instanceof HTMLElement)) return;
    const id = Number(card.dataset.id);
    const product = state.products.find((p) => p.id === id);
    if (product) openProduct(product);
  });
}

async function init() {
  const res = await fetch('data/catalog.json');
  if (!res.ok) throw new Error('Каталог ачаалж чадсангүй');
  const data = await res.json();

  state.shop = data.shop;
  state.products = data.products;
  state.categories = data.categories;
  $('#productCount').textContent = String(state.products.length);
  $('#categoryCount').textContent = String(state.categories.length);

  productLayer = bindLayer('#productOverlay', '#productModal', '#productClose');
  cartLayer = bindLayer('#cartOverlay', '#cartDrawer', '#cartClose');
  checkoutLayer = bindLayer('#checkoutOverlay', '#checkoutModal', '#checkoutClose');

  document.addEventListener('error', (event) => {
    const image = event.target;
    if (!(image instanceof HTMLImageElement) || image.src === PLACEHOLDER) return;
    image.src = image.dataset.original || PLACEHOLDER;
    delete image.dataset.original;
  }, true);
  bindNavigation();
  bindCatalog();
  renderShopMeta();
  renderFeatured();
  revealOnScroll($$('#featuredGrid .product-card, .section-head, .about-grid, .info-card, .contact-inner'));
  renderCategories();
  renderGrid();
  renderCart();
  updateCartCount();

  $('#cartButton').addEventListener('click', () => cartLayer.open());
  $('#checkoutBtn').addEventListener('click', () => {
    cartLayer.close();
    renderCheckoutForm();
    checkoutLayer.open();
  });
  $('#year').textContent = String(new Date().getFullYear());
}

init().catch(() => {
  $('#featuredGrid').textContent = 'Каталог ачаалж чадсангүй. Хуудсаа дахин ачаална уу.';
  toast('Алдаа гарлаа. Хуудсыг дахин ачаална уу.');
});
