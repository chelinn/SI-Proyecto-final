import { products, productById, imageOf, money, icon, packId, packFlavors, packSize } from './products.js?v=fotos-marca';
import { initHero } from './hero.js?v=fotos-marca';
import { storageKey, readState, transact, activeHold, activeLot, available, reserveCart, payHold, orderCode, journey, paymentMethods, checkoutMethods, wallets, walletPayment, cardPayment, completedPayment, entries, totalFor, feeFor, orderTotal, validPack, completePacks, stockNeeded, packDescription, orderProductName } from './operations.js';

const categories = ['Todos', 'Especiales', 'Packs'];
const cartActions = ['add', 'favorite', 'removeLater', 'inc', 'dec', 'remove', 'moveLater',
  'substitute', 'testStock', 'reserve', 'editCart', 'failPayment', 'wait', 'unwait', 'packRemove'];
const $ = selector => document.querySelector(selector);

let state = readState();
let category = categories[0];
let cartMessage = '';
let noticeTimeout;
const cart = $('#cart');
const cartBody = $('#cart-body');
const packDialog = $('#pack-selector');
let packDraft;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

function update(change) {
  return transact(latest => {
    state = latest;
    expireHold();
    return change();
  }).catch(error => {
    state = readState();
    refreshStore();
    announce(error.message);
  });
}

const stock = id => available(state, id);

const refreshHero = initHero(stock);
const normalize = value => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('es');
const problems = items => entries(items).filter(([id, amount]) => amount > stock(id));
const cartStock = () => stockNeeded(state.cart, state.packs);
const alternative = id => {
  const needed = cartStock();
  return products.find(product => product.id !== id && product.model && stock(product.id) > (needed[product.id] || 0));
};

const packList = packs => packs?.length ? `<ul class="pack-summary">${packs.map((pack, index) =>
  `<li><strong>Caja ${index + 1}</strong> · ${packDescription(pack)}</li>`).join('')}</ul>` : '';

function productAction(product) {
  return product.id === packId
    ? `<button type="button" class="text-btn" data-pack-configure>Elegir sabores ${icon('bag')}</button>`
    : `<button type="button" class="text-btn" data-add="${product.id}" aria-label="Agregar ${product.name} al carrito">Agregar ${icon('bag')}</button>`;
}

function announce(message) {
  const notice = $('#notice');
  clearTimeout(noticeTimeout);
  notice.textContent = message;
  noticeTimeout = setTimeout(() => { notice.textContent = ''; }, 3200);
}

function etaText(id) {
  const eta = activeLot(state, id)?.eta;
  return eta ? ' · Lote previsto: ' + new Date(eta).toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' }) : '';
}

function waitButton(id) {
  return `<button type="button" class="text-btn" data-wait="${id}">${state.waiting.includes(id) ? 'En lista de espera' : 'Anotarme en la lista de espera'}</button>`;
}

function productCard(product) {
  const { id, name, description, price } = product;
  const available = stock(id) > 0;
  const substitute = available ? null : alternative(id);
  return `<article class="product-card">
    <div class="product-image">
      <img src="${imageOf(product)}" alt="${name}" loading="lazy" width="768" height="620">
      <button type="button" class="icon-btn" data-favorite="${id}" aria-pressed="${state.favorites.includes(id)}" aria-label="Favorito: ${name}">${icon('heart')}</button>
    </div>
    <div class="product-details">
      <h3>${name}</h3><p>${description}</p>
      ${id === packId ? `<details class="pack-contents"><summary>Sabores a elegir</summary><ul>${packFlavors.map(flavor => `<li>${productById[flavor].name}</li>`).join('')}</ul></details>` : ''}
      <p class="status${available ? '' : ' sold-out'}">${available ? 'Disponible' : 'Agotado' + etaText(id)}</p>
      <div class="product-foot"><strong>${money(price)}</strong>
      ${available ? productAction(product) : waitButton(id)}</div>
      ${substitute ? `<button type="button" class="text-btn alternative" data-add="${substitute.id}">Alternativa: ${substitute.name}</button>` : ''}
    </div>
  </article>`;
}

let reveal;
if (!reduced.matches && window.gsap) {
  reveal = new IntersectionObserver(items => {
    for (const item of items) {
      if (!item.isIntersecting) continue;
      reveal.unobserve(item.target);
      if (!reduced.matches) window.gsap.fromTo(item.target, { y: 11, opacity: .65 }, { y: 0, opacity: 1, duration: .42, clearProps: 'opacity,transform' });
    }
  }, { threshold: .12 });
}

function renderCatalog(animate = false) {
  for (const button of $('#filters').children) button.setAttribute('aria-pressed', button.dataset.category === category);
  const query = normalize($('#search').value.trim());
  const matches = products.filter(product =>
    (category === 'Todos' || category === product.category) &&
    normalize([product.name, product.description, ...(product.id === packId ? packFlavors.map(id => productById[id].name) : [])].join(' ')).includes(query));
  $('#results-count').textContent = `${matches.length} ${matches.length === 1 ? 'resultado' : 'resultados'}`;
  const catalog = $('#catalog');
  for (const child of catalog.children) reveal?.unobserve(child);
  catalog.innerHTML = matches.map(productCard).join('') || '<p>No encontramos postres con esa búsqueda.</p>';
  if (animate) for (const child of catalog.querySelectorAll('.product-card')) reveal?.observe(child);
}

function renderSaved() {
  $('#saved-products').innerHTML = products.filter(product => state.favorites.includes(product.id)).map(productCard).join('')
    || '<p>Guarda un postre con el corazón para encontrarlo aquí.</p>';
  const later = products.filter(product => state.later.includes(product.id));
  $('#later-products').innerHTML = later.length
    ? '<h3>Guardados para después</h3><ul>' + later.map(({ id, name }) =>
      `<li>${name} · ${stock(id) ? 'Disponible' : 'Agotado'} <button class="text-btn" data-remove-later="${id}" type="button" aria-label="Quitar ${name} de guardados">Quitar</button></li>`).join('') + '</ul>' : '';
  $('#waiting-products').innerHTML = state.waiting.length
    ? '<h3>Lista de espera</h3><ul>' + products.filter(({ id }) => state.waiting.includes(id)).map(({ id, name }) =>
      `<li>${name} · ${stock(id) ? 'Ya disponible' : 'En espera' + etaText(id)}
      ${stock(id) ? productAction(productById[id]) : ''}
      <button class="text-btn" data-unwait="${id}" type="button">Salir de la lista</button></li>`).join('') + '</ul>' : '';
  $('.featured [data-favorite="alfajor"]').setAttribute('aria-pressed', state.favorites.includes('alfajor'));
  const alfajorAvailable = stock('alfajor') > 0;
  $('.featured [data-add="alfajor"]').hidden = !alfajorAvailable;
  $('.featured [data-wait="alfajor"]').hidden = alfajorAvailable;
}

function renderCount() {
  const count = entries(state.cart).reduce((total, [, quantity]) => total + quantity, 0);
  $('#cart-count').textContent = count;
  $('.cart-toggle').setAttribute('aria-label', `Carrito, ${count} ${count === 1 ? 'producto' : 'productos'}`);
}

function totals(items, method) {
  const subtotal = totalFor(items);
  const fee = feeFor(items, method);
  return `<dl class="total-list">
    <dt>Subtotal</dt><dd>${money(subtotal)}</dd>
    <dt>${method === 'delivery' ? 'Envío (tarifa de prueba)' : 'Recojo'}</dt><dd>${money(fee)}</dd>
    <dt class="total">Total</dt><dd class="total">${money(subtotal + fee)}</dd>
  </dl>`;
}

function renderCartLine([id, quantity]) {
  const product = productById[id];
  const available = stock(id);
  const substitute = alternative(id);
  return `<div class="cart-line">
    <img src="${imageOf(product)}" alt="" width="58" height="58">
    <div><strong>${product.name}</strong><small>${money(product.price)} por unidad</small>
      <div class="stock-actions"><button type="button" class="text-btn" data-remove="${id}" aria-label="Retirar ${product.name}">Retirar</button></div>
      ${quantity > available ? `<div class="stock-note"><small>${available ? `Quedan ${available} unidades.` : 'Producto agotado.'}</small>
        <div class="stock-actions">${substitute ? `<button type="button" class="text-btn" data-substitute="${id}">Cambiar por ${substitute.name}</button>` : ''}
        <button type="button" class="text-btn" data-move-later="${id}">Guardar para después</button>${waitButton(id)}</div>${etaText(id)}</div>` : ''}
    </div>
    <div class="stepper"><button type="button" data-dec="${id}" aria-label="Quitar una unidad de ${product.name}">−</button><span aria-label="${quantity} unidades">${quantity}</span><button type="button" data-inc="${id}" aria-label="Agregar una unidad de ${product.name}"${(cartStock()[id] || 0) >= available ? ' disabled' : ''}>+</button></div>
  </div>`;
}

function renderPackLines(quantity) {
  const product = productById[packId];
  const remaining = quantity - state.packs.length;
  const line = (id, title, detail) => `<div class="cart-line pack-cart-line">
    <img src="${imageOf(product)}" alt="" width="58" height="58">
    <div><strong>${title}</strong><small>${detail}</small><small>${money(product.price)} por caja</small>
      <div class="stock-actions">
        <button type="button" class="text-btn" data-pack-edit="${id}">${id === 'legacy' ? 'Elegir sabores' : 'Editar sabores'}</button>
        <button type="button" class="text-btn" data-pack-remove="${id}">Retirar caja</button>
      </div></div></div>`;
  return state.packs.map((pack, index) => line(pack.id, `Pack de 6 · Caja ${index + 1}`, packDescription(pack))).join('') +
    (remaining > 0 ? line('legacy', remaining === 1 ? 'Caja pendiente' : `${remaining} cajas pendientes`, 'Elige los sabores de cada caja para reservar.') : '');
}

function stockWarning() {
  const shortages = problems(cartStock());
  if (!shortages.length) return '';
  return `<p class="stock-note">Ajusta el carrito o los sabores de tus cajas. ${shortages.map(([id, qty]) =>
    `${productById[id].name}: ${qty} en el carrito, ${stock(id)} disponibles.`).join(' ')}</p>`;
}

function expireHold() {
  if (!state.reservation || state.reservation.expires > Date.now()) return false;
  state.reservation = null;
  cartMessage = 'Venció la reserva. Puedes volver a validar los productos de tu carrito.';
  return true;
}

let expiring = false;
function countdown() {
  if (!state.reservation) return;
  if (!activeHold(state)) {
    if (expiring) return;
    expiring = true;
    update(() => {
      refreshStore();
      $('[data-reserve]')?.focus();
      if (cartMessage) announce(cartMessage);
    }).finally(() => { expiring = false; });
    return;
  }
  const time = $('#hold-clock');
  if (!time) return;
  const seconds = Math.ceil((state.reservation.expires - Date.now()) / 1000);
  time.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function renderPaymentForm(reservation) {
  const method = reservation.payment;
  const draft = reservation.paymentDrafts?.[walletPayment];
  const operation = /^\d{1,12}$/.test(draft?.operation || '') ? draft.operation : '';
  return `<form id="checkout-payment-form" autocomplete="off" data-method="${method ?? ''}" data-hold="${reservation.number}">
    ${method === cardPayment ? `<fieldset class="payment-form-fields"><legend>Datos de tarjeta</legend>
      <p class="hint" id="card-help">Pago simulado. Usa datos ficticios. Escribe de 13 a 19 dígitos para la tarjeta y de 3 a 4 para el CVV.</p>
      <label>Número de tarjeta
        <input type="text" data-card-field="number" inputmode="numeric" maxlength="37" pattern="[0-9 ]{13,37}" aria-describedby="card-help" required>
      </label>
      <label>Nombres del titular
        <input type="text" data-card-field="holder" maxlength="100" aria-describedby="card-help" required>
      </label>
      <label>CVV
        <input type="password" data-card-field="cvv" inputmode="numeric" maxlength="4" pattern="[0-9]{3,4}" aria-describedby="card-help" required>
      </label>
    </fieldset>` : method === walletPayment ? `<fieldset class="payment-form-fields"><legend>Billetera digital</legend>
      <label>Billetera de prueba
        <select name="wallet" required>
          <option value="">Selecciona una opción</option>
          ${wallets.map(wallet => `<option${draft?.wallet === wallet ? ' selected' : ''}>${wallet}</option>`).join('')}
        </select>
      </label>
      <label>Código de operación simulado
        <input type="text" name="operation" value="${operation}" inputmode="numeric" maxlength="12" pattern="[0-9]{3,12}" required>
      </label>
    </fieldset>` : ''}
    <button class="primary-btn checkout-submit" type="submit" data-confirm${completedPayment(reservation) ? '' : ' disabled'}>Confirmar pedido</button>
  </form>`;
}

function renderCheckout(reservation) {
  return `<div class="reservation-timer"><span>Tiempo restante de reserva</span><time id="hold-clock"></time></div>
    <p class="demo-note">Compra simulada. Selecciona un método de pago.</p>
    <ul class="checkout-list">${entries(reservation.items).map(([id, quantity]) => `<li>${quantity} × ${productById[id].name}</li>`).join('')}</ul>
    ${packList(reservation.packs)}
    ${totals(reservation.items, reservation.fulfillment)}
    <fieldset class="checkout-fields"><legend>Método de pago de prueba</legend>
      ${checkoutMethods.map(index => `<label><input type="radio" name="payment" value="${index}"${reservation.payment === index ? ' checked' : ''}> ${paymentMethods[index]}</label>`).join('')}
    </fieldset>
    <div id="payment-form-slot">${renderPaymentForm(reservation)}</div>
    <button class="text-btn" type="button" data-fail-payment>Simular pago fallido</button><br>
    <button class="text-btn" type="button" data-edit-cart>Cancelar reserva y editar carrito</button>`;
}

function renderCart() {
  const active = cartBody.contains(document.activeElement) ? document.activeElement : null;
  const items = entries(state.cart);
  const message = cartMessage ? `<p class="stock-note" role="status">${cartMessage}</p>` : '';
  const hold = activeHold(state);
  if (hold) {
    const previous = $('#checkout-payment-form');
    const card = cart.open && hold.payment === cardPayment &&
      previous?.dataset.hold === String(hold.number) && previous.dataset.method === String(cardPayment)
      ? cardInputs(previous) : null;
    cartBody.innerHTML = renderCheckout(hold);
    if (card) {
      const form = $('#checkout-payment-form');
      for (const input of form.querySelectorAll('[data-card-field]')) input.value = card[input.dataset.cardField];
      form.querySelector('[data-confirm]').disabled = !completedPayment(hold, card);
      if (active?.dataset.cardField) form.querySelector(`[data-card-field="${active.dataset.cardField}"]`)?.focus({ preventScroll: true });
    }
    if (active?.matches('input[name="payment"], #checkout-payment-form select')) {
      [...cartBody.querySelectorAll('input,select')].find(control =>
        control.name === active.name && (!active.matches('input') || control.value === active.value))?.focus({ preventScroll: true });
    }
    countdown();
    return;
  }
  cartBody.innerHTML = message + '<p class="demo-note">Demostración · Stock y tarifa de envío de prueba.</p>' + (items.length
    ? items.map(item => item[0] === packId ? renderPackLines(item[1]) : renderCartLine(item)).join('') + stockWarning() + `
      <fieldset class="checkout-fields"><legend>Entrega</legend>
        <label><input type="radio" name="fulfillment" value="delivery"${state.fulfillment === 'delivery' ? ' checked' : ''}> Envío</label>
        <label><input type="radio" name="fulfillment" value="pickup"${state.fulfillment === 'pickup' ? ' checked' : ''}> Recojo</label>
      </fieldset>
      ${totals(state.cart, state.fulfillment)}
      <button class="primary-btn checkout-submit" type="button" data-reserve>Validar stock y reservar</button>`
    : '<p class="empty">Tu carrito está vacío.</p><a href="#sabores" data-close class="primary-btn">Ver sabores</a>')
    + (!state.cart.tiramisu && !stock('tiramisu') ? '<p><button class="text-btn" type="button" data-test-stock>Probar un producto agotado</button></p>' : '');
  if (active?.matches('input')) {
    [...cartBody.querySelectorAll('input')].find(input => input.name === active.name && input.value === active.value)?.focus();
  } else if (active) {
    const match = [...cartBody.querySelectorAll('button,a')].find(element => !element.disabled && element.outerHTML === active.outerHTML);
    (match || cartBody.querySelector('[data-reserve],a'))?.focus();
  }
}

function renderOrders() {
  $('#orders').innerHTML = state.orders.length ? state.orders.map(order => {
    const steps = journey(order.fulfillment);
    return `<article class="order-card">
      <div class="order-header"><div><h3>Pedido ${orderCode(order.number)}</h3>
      <p class="order-meta">${new Date(order.placed).toLocaleString('es-PE', { dateStyle: 'medium', timeStyle: 'short' })} · ${order.fulfillment === 'delivery' ? 'Envío' : 'Recojo'} · ${paymentMethods[order.payment]}</p></div><strong>${money(orderTotal(order))}</strong></div>
      <p>${entries(order.items).map(([id, qty]) => `${qty} × ${orderProductName(order, id)}`).join(' · ')}</p>
      ${packList(order.packs)}
      <ol class="timeline" aria-label="Estado del pedido">${steps.map((label, i) => `<li class="${i === order.stage ? 'current' : i < order.stage ? 'done' : 'pending'}"${i === order.stage ? ' aria-current="step"' : ''}><span>${i <= order.stage ? icon('check') : i + 1}</span>${label}</li>`).join('')}</ol>
    </article>`;
  }).join('') : '<p class="empty">Cuando confirmes un pedido de prueba, podrás consultar su estado aquí.</p>';
}

function saveLater(id) {
  if (!state.later.includes(id)) state.later.push(id);
  renderSaved();
  announce(`${productById[id].name} se guardó para después.`);
}

function syncCart() {
  renderCount();
  if (cart.open) renderCart();
}

function openDialog(dialog) {
  if (dialog.open) return;
  if (dialog === cart) renderCart();
  dialog.showModal();
}

function packTargetExists(target) {
  if (target === 'legacy') return (state.cart[packId] || 0) > state.packs.length;
  return !target || state.packs.some(pack => pack.id === target);
}

function packCapacity(target) {
  const needed = stockNeeded(state.cart, state.packs.filter(pack => pack.id !== target));
  return Object.fromEntries(packFlavors.map(id => [id, Math.max(0, stock(id) - (needed[id] || 0))]));
}

function packIssue({ target, flavors }) {
  if (activeHold(state)) return 'Cancela la reserva para cambiar el carrito.';
  if (!packTargetExists(target)) return 'Esta caja ya cambió en el carrito. Cierra el selector y vuelve a abrirlo.';
  if ((state.cart[packId] || 0) + Number(!target) > stock(packId)) return 'No hay cajas suficientes. Puedes retirar una caja del carrito o intentar más tarde.';
  const capacity = packCapacity(target);
  const shortages = entries(flavors).filter(([id, qty]) => qty > capacity[id]);
  if (shortages.length) return 'Ajusta estas cantidades: ' + shortages.map(([id]) => productById[id].name).join(', ') + '.';
  if (Object.values(capacity).reduce((total, qty) => total + qty, 0) < packSize) return 'No hay seis unidades libres para armar otra caja con estos sabores.';
  return '';
}

function renderPackDraft() {
  const { flavors, target } = packDraft;
  const capacity = packCapacity(target);
  const count = entries(flavors).reduce((total, [, qty]) => total + qty, 0);
  for (const row of $('#pack-options').children) {
    const id = row.dataset.flavor;
    const qty = flavors[id] || 0;
    row.querySelector('output').textContent = qty;
    row.querySelector('small').textContent = capacity[id] ? `${capacity[id]} disponibles para esta caja` : 'Agotado para esta caja';
    row.querySelector('[data-pack-minus]').disabled = !qty;
    row.querySelector('[data-pack-plus]').disabled = count >= packSize || qty >= capacity[id];
  }
  $('#pack-count').textContent = `${count} de ${packSize}`;
  const issue = packIssue(packDraft);
  const feedback = $('#pack-feedback');
  feedback.textContent = issue;
  feedback.hidden = !issue;
  const save = $('[data-pack-save]');
  save.textContent = target ? 'Guardar sabores' : `Agregar al carrito · ${money(productById[packId].price)}`;
  save.disabled = Boolean(issue) || !validPack(flavors);
}

function openPack(target) {
  if (activeHold(state)) {
    openDialog(cart);
    announce('Cancela la reserva para cambiar el carrito.');
    return;
  }
  if (!packTargetExists(target)) return;
  const original = state.packs.find(pack => pack.id === target);
  packDraft = { target, original: original && packDescription(original), flavors: { ...original?.flavors } };
  $('#pack-options').innerHTML = packFlavors.map(id => `<li data-flavor="${id}">
    <div><strong>${productById[id].name}</strong><small></small></div>
    <div class="stepper">
      <button type="button" data-pack-minus="${id}" aria-label="Quitar ${productById[id].name}">−</button><output aria-label="Cantidad de ${productById[id].name}"></output>
      <button type="button" data-pack-plus="${id}" aria-label="Añadir ${productById[id].name}">+</button>
    </div></li>`).join('');
  renderPackDraft();
  openDialog(packDialog);
}

function savePack(draft) {
  const { target, flavors, original } = draft;
  if (!validPack(flavors) || packIssue(draft)) {
    if (packDialog.open) renderPackDraft();
    return;
  }
  const existing = state.packs.find(pack => pack.id === target);
  if (existing && packDescription(existing) !== original) {
    const feedback = $('#pack-feedback');
    feedback.textContent = 'Los sabores cambiaron en otra pestaña. Cierra el selector y vuelve a abrirlo.';
    feedback.hidden = false;
    return;
  }
  if (existing) existing.flavors = flavors;
  else {
    state.packs.push({ id: crypto.randomUUID(), flavors });
    if (!target) state.cart[packId] = (state.cart[packId] || 0) + 1;
  }
  cartMessage = '';
  packDialog.close();
  syncCart();
  announce(target ? 'Sabores guardados.' : 'Agregaste una caja al carrito.');
}

function addToCart(id) {
  if (id === packId) return openPack();
  if (state.reservation) {
    openDialog(cart);
    announce('Cancela la reserva para cambiar los productos.');
    return;
  }
  const quantity = state.cart[id] || 0;
  if (stock(id) <= (cartStock()[id] || 0)) {
    announce(stock(id) ? 'Esa es la cantidad disponible de este postre.' : 'Este postre está agotado.');
    return;
  }
  state.cart[id] = quantity + 1;
  cartMessage = '';
  syncCart();
  announce(`${productById[id].name} en tu carrito.`);
  if (!reduced.matches && window.gsap) window.gsap.fromTo('#cart-count', { scale: 1.35 }, { scale: 1, duration: .35, overwrite: true });
}

function reserve() {
  if (state.reservation || !entries(state.cart).length) return;
  if (!completePacks(state.cart, state.packs)) {
    cartMessage = 'Elige seis cuchareables por caja antes de reservar.';
    renderCart();
    return;
  }
  if (problems(cartStock()).length) {
    cartMessage = 'Revisa la disponibilidad de los productos marcados para continuar.';
    renderCart();
    return;
  }
  if (!reserveCart(state)) return;
  refreshStore();
  $('input[name="payment"]')?.focus();
}

function confirmOrder(number, card) {
  if (!payHold(state, number, card)) {
    refreshStore();
    announce(cartMessage || 'La reserva ya cambió o el pago no se pudo confirmar.');
    return;
  }
  cartMessage = '';
  cart.close();
  refreshStore();
  location.hash = '#pedidos';
  $('#orders-title').setAttribute('tabindex', '-1');
  $('#orders-title').focus({ preventScroll: true });
  announce('Tu pedido de prueba quedó confirmado.');
}

$('#filters').innerHTML = categories.map(item => `<button class="pill" type="button" data-category="${item}">${item}</button>`).join('');
$('#featured-price').textContent = money(productById.alfajor.price);
$('#search').addEventListener('input', () => renderCatalog(true));

document.addEventListener('click', event => {
  const action = event.target.closest('button,a[data-close]');
  if (!action) return;
  const data = action.dataset;
  if (data.open) openDialog(document.getElementById(data.open));
  if ('close' in data) action.closest('dialog')?.close();
  if ('packConfigure' in data || data.packEdit) openPack(data.packEdit);
  if (data.packPlus || data.packMinus) {
    const id = data.packPlus || data.packMinus;
    const count = (packDraft.flavors[id] || 0) + (data.packPlus ? 1 : -1);
    if (count) packDraft.flavors[id] = count;
    else delete packDraft.flavors[id];
    renderPackDraft();
    if (action.disabled) action.parentElement.querySelector('button:not(:disabled)')?.focus();
  }
  if ('packSave' in data) {
    const draft = { ...packDraft, flavors: { ...packDraft.flavors } };
    action.disabled = true;
    update(() => {
      if (packDialog.open && packDraft.target === draft.target) savePack(draft);
    });
  }
  if (data.category) {
    category = data.category;
    renderCatalog(true);
  }
  if (!cartActions.some(key => key in data)) return;
  const holdNumber = activeHold(state)?.number;
  update(() => {
    if (data.add) addToCart(data.add);
    if (data.favorite) {
      const id = data.favorite;
      const remove = state.favorites.includes(id);
      state.favorites = remove ? state.favorites.filter(item => item !== id) : [...state.favorites, id];
      const inSaved = action.closest('#saved-products');
      for (const button of document.querySelectorAll(`[data-favorite="${id}"]`)) button.setAttribute('aria-pressed', !remove);
      renderSaved();
      if (inSaved) ($(`#saved-products [data-favorite="${id}"]`) || $('[href="#favoritos"]'))?.focus();
      announce(remove ? 'Postre retirado de favoritos.' : 'Postre guardado en favoritos.');
    }
    if (data.removeLater) {
      state.later = state.later.filter(id => id !== data.removeLater);
      renderSaved();
      $('[href="#favoritos"]').focus();
    }
    if (data.inc) addToCart(data.inc);
    if (data.packRemove && !activeHold(state) && packTargetExists(data.packRemove)) {
      state.packs = state.packs.filter(pack => pack.id !== data.packRemove);
      if (--state.cart[packId] === 0) delete state.cart[packId];
      cartMessage = '';
      syncCart();
    }
    if (data.dec || data.remove || data.moveLater || data.substitute) {
      if (state.reservation) return;
      const id = data.dec || data.remove || data.moveLater || data.substitute;
      if (data.dec && state.cart[id] > 1) state.cart[id]--;
      else {
        if (data.moveLater) saveLater(id);
        if (data.substitute) {
          const swap = alternative(id);
          if (!swap) return;
          state.cart[swap.id] = (state.cart[swap.id] || 0) + Math.min(state.cart[id], stock(swap.id) - (cartStock()[swap.id] || 0));
        }
        delete state.cart[id];
      }
      cartMessage = '';
      syncCart();
    }
    if ('testStock' in data && !state.reservation && !stock('tiramisu')) {
      state.cart.tiramisu = 1;
      cartMessage = 'Ejemplo de stock: resuelve el producto agotado para continuar.';
      syncCart();
    }
    if ('reserve' in data) reserve();
    if ('editCart' in data || 'failPayment' in data) {
      if (holdNumber == null || activeHold(state)?.number !== holdNumber) return;
      state.reservation = null;
      cartMessage = 'failPayment' in data ? 'Pago de prueba fallido. Liberamos las unidades y conservamos tu carrito.' : 'Reserva cancelada. Puedes editar el carrito.';
      refreshStore();
      $('[data-reserve]')?.focus();
    }
    if (data.wait || data.unwait) {
      const id = data.wait || data.unwait;
      if (data.wait && !state.waiting.includes(id)) state.waiting.push(id);
      if (data.unwait) state.waiting = state.waiting.filter(item => item !== id);
      refreshStore();
      if (data.wait) $('[data-wait="' + id + '"]')?.focus({ preventScroll: true });
      announce(data.wait ? 'Te anotaste en la lista de espera.' : 'Saliste de la lista de espera.');
    }
  });
});

function cardInputs(form) {
  return Object.fromEntries([...form.querySelectorAll('[data-card-field]')].map(input => [input.dataset.cardField, input.value]));
}

function saveWalletField(form, name, value) {
  const number = activeHold(state)?.number;
  const valid = name === 'wallet' ? wallets.includes(value) : /^\d{1,12}$/.test(value);
  update(() => {
    const hold = activeHold(state);
    if (!hold || hold.number !== number || hold.payment !== walletPayment) {
      renderCart();
      return;
    }
    hold.paymentDrafts ??= {};
    const draft = hold.paymentDrafts[walletPayment] ??= {};
    if (valid) draft[name] = value;
    else delete draft[name];
    if (!form.isConnected) return;
    form.querySelector('[data-confirm]').disabled = !completedPayment(hold) ||
      form.elements.wallet.value !== draft.wallet || form.elements.operation.value !== draft.operation;
  });
}

cart.addEventListener('input', event => {
  const { form, name, value } = event.target;
  if (form?.id !== 'checkout-payment-form') return;
  if (form.dataset.method === String(cardPayment)) {
    const hold = activeHold(state);
    form.querySelector('[data-confirm]').disabled = hold?.payment !== cardPayment || !completedPayment(hold, cardInputs(form));
  }
  if (form.dataset.method === String(walletPayment) && name === 'operation') {
    form.querySelector('[data-confirm]').disabled = true;
    saveWalletField(form, name, value);
  }
});

cart.addEventListener('change', event => {
  const { name, value, form } = event.target;
  if (form?.id === 'checkout-payment-form') {
    if (form.dataset.method === String(walletPayment) && name === 'wallet') {
      form.querySelector('[data-confirm]').disabled = true;
      saveWalletField(form, name, value);
    }
    return;
  }
  const number = activeHold(state)?.number;
  update(() => {
    const hold = activeHold(state);
    if (name === 'fulfillment' && !hold) state.fulfillment = value;
    if (name === 'payment' && hold && hold.number === number && checkoutMethods.some(method => String(method) === value)) {
      hold.payment = Number(value);
      $('#payment-form-slot').innerHTML = renderPaymentForm(hold);
      return;
    }
    renderCart();
  });
});

cart.addEventListener('submit', event => {
  const form = event.target;
  if (form.id !== 'checkout-payment-form') return;
  event.preventDefault();
  const number = activeHold(state)?.number;
  const method = form.dataset.method;
  const card = cardInputs(form);
  const submitted = new FormData(form);
  update(() => {
    const hold = activeHold(state);
    const details = completedPayment(hold, card);
    const matchesDraft = details && (hold.payment !== walletPayment ||
      Object.entries(details).every(([name, value]) => submitted.get(name) === value));
    if (number == null || hold?.number !== number || method !== String(hold.payment) || !matchesDraft) {
      renderCart();
      announce(cartMessage || 'Revisa los datos de prueba antes de confirmar.');
      return;
    }
    confirmOrder(number, card);
  });
});

cart.addEventListener('close', () => {
  for (const field of cart.querySelectorAll('[data-card-field]')) field.value = '';
});

for (const dialog of document.querySelectorAll('dialog')) {
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
}

function highlightNav() {
  const target = location.hash || '#inicio';
  for (const link of document.querySelectorAll('.nav a')) {
    const current = target === link.getAttribute('href');
    link.classList.toggle('active', current);
    if (current) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
}

window.addEventListener('hashchange', highlightNav);
function refreshStore() {
  renderCount();
  renderCatalog();
  renderSaved();
  renderOrders();
  refreshHero();
  if (cart.open) renderCart();
  if (packDialog.open) renderPackDraft();
}

window.addEventListener('storage', event => {
  if (event.key !== storageKey && event.key !== null) return;
  state = readState();
  refreshStore();
});

let scrollFrame;
window.addEventListener('scroll', () => {
  if (reduced.matches || scrollFrame) return;
  scrollFrame = requestAnimationFrame(() => {
    scrollFrame = 0;
    const photo = $('.atelier-image');
    const rect = photo.getBoundingClientRect();
    if (rect.bottom >= 0 && rect.top < innerHeight) {
      const offset = Math.max(-12, Math.min(12, (innerHeight * .5 - rect.top - rect.height / 2) * .035));
      photo.style.setProperty('--macro-offset', offset + 'px');
    }
  });
}, { passive: true });
reduced.addEventListener('change', () => {
  if (reduced.matches) $('.atelier-image').style.removeProperty('--macro-offset');
});

highlightNav();
renderCount();
renderCatalog(true);
renderSaved();
renderOrders();
update(() => refreshStore());
setInterval(countdown, 250);
