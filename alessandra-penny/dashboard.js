import { products, productById, money } from './products.js';
import { storageKey, readState, transact, entries, totalFor, feeFor, orderTotal, orderCode, journey,
  activeHold, reserved, available, low, activeLot, createLot, addStock, paymentMethods, packDescription, orderProductName } from './operations.js';

const views = {
  resumen: ['Resumen', 'Todo en su punto', 'Pedidos, ventas y disponibilidad de hoy, en un solo lugar.'],
  pedidos: ['Pedidos', 'Del carrito a la mesa', 'Consulta las reservas activas y el estado de los pedidos pagados.'],
  inventario: ['Inventario', 'Cada unidad cuenta', 'Consulta el saldo físico, las reservas activas y las unidades disponibles.'],
  reposicion: ['Reposición', 'Prepararnos para el próximo antojo', 'Programa lotes y registra su recepción para actualizar la tienda.'],
  cocina: ['Cocina', 'Cada capa, en su momento', 'Las comandas aparecen cuando se confirma el pago y se descuenta el stock.'],
};
const stages = ['Pago confirmado', 'Recibido', 'En preparación', 'Listo'];
const lotStates = { generated: 'Generada', production: 'En producción', completed: 'Completada' };
const nextAction = ['Recibir en cocina', 'Iniciar preparación', 'Marcar listo', 'Despachar', 'Marcar entregado'];
const $ = selector => document.querySelector(selector);
const main = $('#contenido');
const day = new Intl.DateTimeFormat('es-PE', { dateStyle: 'long' });
const moment = new Intl.DateTimeFormat('es-PE', { dateStyle: 'short', timeStyle: 'short' });
const clock = new Intl.DateTimeFormat('es-PE', { hour: '2-digit', minute: '2-digit' });
const number = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 1 });
const lotCode = id => 'RP-' + String(id).padStart(3, '0');
const icon = name => `<svg aria-hidden="true"><use href="#${name}"/></svg>`;
const tag = (value, tone = '') => `<span class="tag ${tone}">${value}</span>`;
const empty = text => `<p class="empty">${text}</p>`;
const metric = (label, value, detail) => `<div class="kpi"><p class="hint">${label}</p><strong>${value}</strong><p class="sub">${detail}</p></div>`;
const fulfillment = type => type === 'delivery' ? 'Envío' : 'Recojo';
const units = items => entries(items).reduce((sum, [, qty]) => sum + qty, 0);
const itemsText = order => entries(order.items).map(([id, qty]) => `${qty} × ${orderProductName(order, id)}`).join(' · ');
const packList = order => order.packs?.length ? `<ul>${order.packs.map((pack, i) =>
  `<li><strong>Caja ${i + 1}</strong> · ${packDescription(pack)}</li>`).join('')}</ul>` : '';
const percent = (balance, reference) => number.format(100 * balance / reference) + '%';
let state = readState();
let referenceProduct = 'alfajor';
let seenHold = activeHold(state)?.number;
let view = 'resumen';
let flashTimer;
const filters = { resumen: 'all', pedidos: 'all', inventario: 'all', reposicion: 'all', cocina: 'all' };

function notice(message) {
  const toast = $('#dashboard-notice');
  toast.hidden = false;
  toast.textContent = message;
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => { toast.hidden = true; }, 4300);
}

function filtersFor(items) {
  return `<div class="filters" role="group" aria-label="Filtrar ${views[view][0].toLowerCase()}">${items.map(([id, label]) =>
    `<button type="button" class="filter" data-filter="${id}" aria-pressed="${filters[view] === id}">${label}</button>`).join('')}</div>`;
}

function allOrders() {
  const hold = activeHold(state);
  return hold ? [{ ...hold, onHold: true }, ...state.orders] : state.orders;
}

function orderStatus(order) {
  if (order.onHold) return tag('Reservado', 'amber');
  return tag(stages[order.stage] || journey(order.fulfillment)[order.stage], order.stage >= 3 ? 'green' : '');
}

function history(order) {
  return `<ol class="history">${journey(order.fulfillment).slice(0, order.stage + 1).map((step, index) =>
    `<li>${icon('check')} ${step}${order.history?.[index] ? ' · ' + clock.format(order.history[index]) : ''}</li>`).join('')}</ol>`;
}

function advanceButton(order, className = 'btn secondary') {
  const last = journey(order.fulfillment).length - 1;
  if (order.onHold || order.stage >= last) return '';
  const action = order.stage + 1 === last ? 'Marcar entregado' : nextAction[order.stage];
  return `<button type="button" class="${className}" data-advance="${order.number}" data-stage="${order.stage}">${action}</button>`;
}

function ordersTable(orders, detail = false) {
  if (!orders.length) return empty('No hay pedidos para este filtro.');
  return `<div class="table-wrap" role="region" aria-label="Tabla de pedidos" tabindex="0"><table class="orders-table">
    <thead><tr><th scope="col">Pedido</th><th scope="col">Entrega</th><th scope="col">Productos</th><th scope="col">Total</th><th scope="col">Estado</th></tr></thead>
    <tbody>${orders.map(order => `<tr>
      <th scope="row">${orderCode(order.number)}</th><td>${fulfillment(order.fulfillment)}</td>
      <td>${units(order.items)} u.${detail ? `<details data-order="${order.number}"><summary>Ver detalle</summary><p>${itemsText(order)}</p>${packList(order)}
        <p>${order.onHold ? 'Vence a las ' + clock.format(order.expires) : 'Pago confirmado · ' + (paymentMethods[order.payment] || 'Método de prueba')}</p>
        ${order.onHold ? '' : history(order)}</details>` : ''}</td>
      <td class="amount">${money(order.onHold ? totalFor(order.items) + feeFor(order.items, order.fulfillment) : orderTotal(order))}</td>
      <td>${orderStatus(order)}${detail && order.stage >= 3 ? '<br>' + advanceButton(order) : ''}</td>
    </tr>`).join('')}</tbody></table></div>`;
}

function overview() {
  const today = state.orders.filter(order => day.format(order.placed) === day.format(Date.now()));
  const sales = today.reduce((sum, order) => sum + orderTotal(order), 0);
  const inProgress = state.orders.filter(order => order.stage < journey(order.fulfillment).length - 1);
  const totalUnits = today.reduce((sum, order) => sum + units(order.items), 0);
  const inStock = products.filter(({ id }) => available(state, id) > 0).length;
  const recent = allOrders().filter(order => filters.resumen === 'all' ||
    (filters.resumen === 'open' && !order.onHold && order.stage < 3) || (filters.resumen === 'ready' && order.stage === 3)).slice(0, 5);
  const amounts = Array(24).fill(0);
  for (const order of today) amounts[new Date(order.placed).getHours()] += orderTotal(order);
  const max = Math.max(1, ...amounts);
  const lowProducts = products.filter(({ id }) => low(state, id));
  return `<div class="kpis">${metric('Ventas confirmadas', money(sales), 'Pagos de hoy · Incluye envío')}
    ${metric('Pedidos en operación', inProgress.length, 'Pagados y pendientes de entrega')}
    ${metric('Unidades vendidas', totalUnits, 'Descontadas al confirmar el pago')}
    ${metric('Productos disponibles', inStock + ' de ' + products.length, 'Saldo físico menos reservas')}</div>
    <div class="grid"><div class="stack">
      <section class="panel"><h2>Pedidos recientes</h2><p class="hint">Últimos cinco pedidos del filtro activo.</p>
        ${filtersFor([['all', 'Todos'], ['open', 'Por preparar'], ['ready', 'Listos']])}
        ${ordersTable(recent)}<p><a class="link" href="#pedidos">Ver todos los pedidos</a></p></section>
      <section class="panel"><h2>Ventas por hora</h2><p class="hint">${money(sales)} cobrados hoy</p>
        <ol class="chart" aria-label="Importes cobrados por hora">${amounts.map((amount, i) =>
          `<li aria-label="${i}:00 · ${money(amount)}" title="${i}:00 · ${money(amount)}"${amount ? ' data-sales' : ''}><i style="height:${Math.round(amount / max * 92)}%"></i><span>${i % 4 === 0 ? i : ''}</span></li>`).join('')}</ol>
        ${today.length ? `<ul class="divided">${amounts.map((amount, i) => amount ? `<li>${i}:00 <strong>${money(amount)}</strong></li>` : '').join('')}</ul>` : empty('Todavía no hay ventas confirmadas hoy.')}</section>
    </div><div class="stack">
      <section class="panel"><h2>Disponibilidad ahora</h2><p class="hint">Saldo físico − reservas = disponible</p>
        <ul class="divided">${products.map(({ id, name }) => `<li><div><strong>${name}</strong><small>${percent(state.balance[id], state.reference[id])} de referencia</small></div>
          <strong class="amount ${low(state,id) ? 'is-low' : ''}">${state.balance[id]} − ${reserved(state,id)} = ${available(state,id)}</strong></li>`).join('')}</ul></section>
      <section class="panel callout"><h2>Alertas de reposición</h2>
        ${lowProducts.length ? `<ul class="divided">${lowProducts.map(({ id, name }) => `<li><div><strong>${name}</strong>
          <small>${activeLot(state,id) ? lotCode(activeLot(state,id).number) + ' · ' + lotStates[activeLot(state,id).status] : 'Pendiente de generar'}</small></div>${tag(percent(state.balance[id],state.reference[id]), 'wine')}</li>`).join('')}</ul>` : '<p>Todos los productos están al 20 % o más de su referencia.</p>'}
        <a class="link" href="#reposicion">Abrir reposición</a></section>
    </div></div>`;
}

function ordersView() {
  const rows = allOrders().filter(order => filters.pedidos === 'all' ||
    (filters.pedidos === 'hold' ? order.onHold : !order.onHold));
  return `<section class="panel"><h2>Registro de pedidos</h2>
    ${filtersFor([['all', 'Todos'], ['hold', 'Reservados'], ['paid', 'Pagados']])}${ordersTable(rows, true)}</section>`;
}

function inventory() {
  const lows = products.filter(({ id }) => low(state,id));
  const selected = products.filter(({ id }) => filters.inventario === 'all' ||
    (filters.inventario === 'low' ? low(state,id) : reserved(state,id) > 0));
  const lastSale = state.movements.find(movement => movement.type === 'sale');
  const movements = lastSale ? state.movements.filter(item => item.type === 'sale' && item.source === lastSale.source) : [];
  const options = selectedId => products.map(({ id, name }) =>
    `<option value="${id}"${id === selectedId ? ' selected' : ''}>${name}</option>`).join('');
  return `<div class="kpis three">
    ${metric('Último descuento', movements.reduce((sum, movement) => sum - movement.qty, 0) + ' u.', lastSale ? orderCode(lastSale.source) : 'Sin descuentos registrados')}
    ${metric('Reservas activas', units(activeHold(state)?.stockItems || activeHold(state)?.items || {}) + ' u.', 'Bloquean disponibilidad')}
    ${metric('Productos bajo el umbral', lows.length, 'Saldo físico inferior al 20 %')}</div>
    <div class="stack">
      <section class="panel"><h2>Inventario por producto</h2><p class="hint">La alerta usa el saldo físico y se activa por debajo del 20 %.</p>
        ${filtersFor([['all', 'Todos los productos'], ['low', 'Bajo stock'], ['held', 'Con reserva']])}
        ${selected.length ? `<div class="table-wrap" role="region" aria-label="Tabla de inventario" tabindex="0"><table class="inventory-table">
          <thead><tr><th scope="col">Producto</th><th scope="col">Ref.</th><th scope="col">Saldo</th><th scope="col">Reservadas</th><th scope="col">Disponibles</th><th scope="col">Nivel</th><th scope="col">Reposición</th></tr></thead>
          <tbody>${selected.map(({ id, name }) => {
            const lot = activeLot(state,id);
            return `<tr><th scope="row">${name}</th><td>${state.reference[id]}</td><td><strong>${state.balance[id]}</strong></td><td>${reserved(state,id)}</td><td>${available(state,id)}</td>
              <td class="${low(state,id) ? 'is-low' : ''}">${percent(state.balance[id],state.reference[id])}</td>
              <td>${lot ? `<a class="link" href="#reposicion">${lotCode(lot.number)} · ${lotStates[lot.status]}</a>` :
                low(state,id) ? `<button type="button" class="btn secondary" data-generate="${id}">Generar reposición</button>` : tag('Sin alerta')}</td></tr>`;
          }).join('')}</tbody></table></div>` : empty('No hay productos para este filtro.')}</section>
      <div class="grid"><section class="panel"><h2>Simular entrada</h2><p class="hint">Agrega unidades a un producto existente. Si ya tiene un lote activo, registra su recepción en Reposición.</p>
        <form class="inline" data-form="entry"><label>Producto <select name="product">${options()}</select></label>
          <label>Unidades <input name="quantity" type="number" min="1" step="1" required></label><button class="btn">Agregar al saldo</button></form></section>
      <section class="panel"><h2>Referencia de reposición</h2><p class="hint">Unidades que se usan para calcular el nivel de stock de cada producto.</p>
        <form class="inline" data-form="reference"><label>Producto <select name="product">${options(referenceProduct)}</select></label><label>Unidades de referencia <input name="quantity" type="number" min="1" step="1" value="${state.reference[referenceProduct]}" required></label><button class="btn secondary">Guardar referencia</button></form></section></div>
      <section class="panel"><h2>Movimientos recientes</h2>
        ${state.movements.length ? `<ul class="divided">${state.movements.slice(0, 8).map(move => {
          const source = move.type === 'sale' ? 'Venta ' + orderCode(move.source) : move.type === 'received' ? 'Recepción ' + lotCode(move.source) : 'Entrada simulada';
          return `<li><div><strong>${productById[move.product].name} · ${source}</strong><small>${moment.format(move.at)} · Saldo ${move.before} → ${move.after}</small></div><span class="amount ${move.qty < 0 ? 'is-low' : ''}">${move.qty > 0 ? '+' : '−'}${Math.abs(move.qty)} u.</span></li>`;
        }).join('')}</ul>` : empty('Los pagos y las entradas de inventario aparecerán aquí.')}</section>
    </div>`;
}

function lotCard(lot) {
  const statusTone = { generated: 'wine', production: 'amber', completed: 'green' };
  return `<article class="panel"><div class="ticket-head"><h2>${lotCode(lot.number)} · ${productById[lot.product].name}</h2>${tag(lotStates[lot.status], statusTone[lot.status])}</div>
    <p class="hint">${lot.source ? 'Pago de ' + orderCode(lot.source) : 'Generada desde inventario'} · ${moment.format(lot.created)}</p>
    <div class="lot-meta"><div><span class="hint">Saldo al generar</span><strong>${lot.balance}</strong></div>
      <div><span class="hint">Referencia</span><strong>${lot.reference}</strong></div>
      <div><span class="hint">Unidades del lote</span><strong>${lot.qty}</strong></div></div>
    <p class="hint">${percent(lot.balance,lot.reference)} al generar · Umbral inferior al 20 %</p>
    ${lot.eta ? `<p class="hint">Lote previsto: ${moment.format(lot.eta)}</p>` : ''}
    ${lot.status === 'generated' ? `<form class="inline" data-form="schedule" data-lot="${lot.number}">
       <label>Fecha y hora previstas <input type="datetime-local" name="eta"></label><button class="btn">Programar reposición</button></form>` : ''}
    ${lot.status === 'production' ? `<p><button type="button" class="btn" data-receive="${lot.number}">Recibir lote · +${lot.qty} u.</button></p>` : ''}
    ${lot.received ? `<p class="hint">Recibido el ${moment.format(lot.received)}</p>` : ''}
    ${state.waiting.includes(lot.product) ? '<p class="hint">Hay interés registrado en la lista de espera.</p>' : ''}</article>`;
}

function replenishment() {
  const pending = products.filter(({ id }) => low(state,id) && !activeLot(state,id));
  const lotFilters = Object.entries(lotStates).map(([key, label]) => [key, label + ' · ' + state.lots.filter(lot => lot.status === key).length]);
  const visible = state.lots.filter(lot => filters.reposicion === 'all' || lot.status === filters.reposicion);
  return `<div class="stack">
    ${pending.length ? `<section class="panel callout"><h2>Productos bajo el 20 %</h2><p>Estos productos tienen saldo bajo y todavía no tienen un lote activo.</p>
      <ul class="divided">${pending.map(({ id, name }) => `<li><div><strong>${name}</strong><small>${state.balance[id]} de ${state.reference[id]} u. · ${percent(state.balance[id],state.reference[id])}</small></div>
        <button type="button" class="btn secondary" data-generate="${id}">Generar reposición</button></li>`).join('')}</ul></section>` : ''}
    <section class="panel"><h2>Lotes de reposición</h2><p class="hint">El saldo de la tienda aumenta cuando registras la recepción.</p>
      ${filtersFor([['all', 'Todas · ' + state.lots.length], ...lotFilters])}
      ${visible.length ? `<div class="lots">${visible.map(lotCard).join('')}</div>` : empty('No hay lotes para este filtro.')}</section>
  </div>`;
}

function kitchen() {
  const active = state.orders.filter(order => order.stage <= 3 && (filters.cocina === 'all' || filters.cocina === order.fulfillment));
  const columns = [[0, 'Recibidos'], [2, 'En preparación'], [3, 'Listos']];
  const recent = active[0];
  return `${filtersFor([['all', 'Todos los pedidos'], ['delivery', 'Envío'], ['pickup', 'Recojo']])}
    <div class="boards">${columns.map(([stage, label]) => {
      const tickets = active.filter(order => stage === 0 ? order.stage <= 1 : order.stage === stage).reverse();
      return `<section class="kitchen-column"><div class="column-title"><h2>${label}</h2>${tag(tickets.length, stage === 3 ? 'green' : '')}</div>
        ${tickets.length ? tickets.map(order => `<article class="ticket"><div class="ticket-head"><h3>${orderCode(order.number)}</h3><span class="hint">${clock.format(order.placed)}</span></div>
        <p class="hint">Comanda C-${String(order.number).padStart(4,'0')} · Pago confirmado</p>
        <ul>${entries(order.items).map(([id, qty]) => `<li>${qty} × ${orderProductName(order, id)}</li>`).join('')}</ul>
        ${packList(order)}
        ${tag(fulfillment(order.fulfillment))}<br>${advanceButton(order)}</article>`).join('') : empty('Sin comandas.')}</section>`;
    }).join('')}</div>
    ${recent ? `<section class="panel"><h2>Recorrido de ${orderCode(recent.number)}</h2>${history(recent)}</section>` : ''}
    <section class="panel"><h2>Entregas</h2><p class="hint">Los envíos despachados se gestionan desde el registro de pedidos.</p><a class="link" href="#pedidos">Ir a pedidos</a></section>`;
}

function render() {
  const [label, title, description] = views[view];
  $('#breadcrumb').textContent = label;
  $('#updated').innerHTML = '<i></i> ' + 'Actualizado a las ' + clock.format(Date.now());
  const alerts = products.filter(({ id }) => low(state,id)).length;
  $('#alert-link span').textContent = alerts || '';
  $('#alert-link').setAttribute('aria-label', `Ver inventario: ${alerts} alertas`);
  for (const link of document.querySelectorAll('#nav a')) {
    if (link.hash === '#' + view) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  const renderView = { resumen: overview, pedidos: ordersView, inventario: inventory, reposicion: replenishment, cocina: kitchen };
  main.innerHTML = `<div class="heading"><div><h1>${title}</h1><p>${description}</p></div>${tag(day.format(Date.now()))}</div>${renderView[view]()}`;
  seenHold = activeHold(state)?.number;
}

function route(focus = false) {
  const tab = location.hash.slice(1);
  if (tab === 'contenido' && main.childElementCount) return;
  view = Object.hasOwn(views, tab) ? tab : 'resumen';
  render();
  if (focus) {
    scrollTo(0, 0);
    main.focus({ preventScroll: true });
  }
}

async function update(change, focus = true) {
  try {
    const updated = await transact(change);
    state = updated.state;
    render();
    if (focus) main.focus({ preventScroll: true });
    notice(updated.result);
  } catch (error) {
    notice(error.message);
  }
}

main.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  const { filter, generate, receive, advance, stage } = button.dataset;
  if (filter) {
    filters[view] = filter;
    render();
    main.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
  }
  if (generate) update(latest => {
    const lot = createLot(latest, generate);
    return lot ? `${lotCode(lot.number)} generada por ${lot.qty} unidades.` : 'El producto ya tiene reposición activa o su saldo está al 20 % o más.';
  });
  if (receive) update(latest => {
    const lot = latest.lots.find(item => item.number === Number(receive));
    return lot && addStock(latest, lot.product, lot.qty, lot) ? `Lote recibido. Se agregaron ${lot.qty} unidades.` : 'Solo se puede recibir una vez un lote en producción.';
  });
  if (advance) update(latest => {
    const order = latest.orders.find(item => item.number === Number(advance));
    const steps = order && journey(order.fulfillment);
    if (!order || order.stage !== Number(stage) || order.stage >= steps.length - 1) return 'El pedido ya cambió de estado.';
    order.history ??= [order.placed];
    order.stage++;
    order.history[order.stage] = Date.now();
    return `${orderCode(order.number)} · ${steps[order.stage]}.`;
  });
});

main.addEventListener('change', event => {
  if (!event.target.matches('[data-form="reference"] select')) return;
  referenceProduct = event.target.value;
  event.target.form.elements.quantity.value = state.reference[referenceProduct];
});

main.addEventListener('submit', event => {
  event.preventDefault();
  const form = event.target;
  const data = new FormData(form);
  update(latest => {
    if (form.dataset.form === 'entry') {
      const id = data.get('product');
      const qty = Number(data.get('quantity'));
      if (activeLot(latest,id)) return 'Este producto tiene un lote activo. Usa Recibir lote en Reposición.';
      return addStock(latest,id,qty) ? `Entrada registrada: +${qty} unidades de ${productById[id].name}.` : 'Ingresa una cantidad válida.';
    }
    if (form.dataset.form === 'reference') {
      const id = data.get('product');
      const qty = Number(data.get('quantity'));
      if (!Object.hasOwn(productById, id) || !Number.isSafeInteger(qty) || qty < 1) return 'Ingresa una referencia válida.';
      latest.reference[id] = qty;
      return `Referencia guardada para ${productById[id].name}.`;
    }
    const lot = latest.lots.find(item => item.number === Number(form.dataset.lot));
    if (!lot || lot.status !== 'generated') return 'Este lote ya está programado o fue recibido.';
    const raw = data.get('eta');
    const eta = raw ? new Date(raw).getTime() : null;
    if (raw && !Number.isFinite(eta)) return 'Ingresa una fecha válida.';
    lot.status = 'production';
    lot.eta = eta;
    return `${lotCode(lot.number)} pasó a producción.`;
  });
});

window.addEventListener('hashchange', () => route(true));
window.addEventListener('storage', event => {
  if (event.key !== storageKey && event.key !== null) return;
  const next = readState();
  const visibleState = snapshot => JSON.stringify([snapshot.balance, snapshot.reference, snapshot.orders, snapshot.lots,
    snapshot.movements, snapshot.waiting, activeHold(snapshot)?.number]);
  const changed = visibleState(state) !== visibleState(next) || seenHold !== activeHold(next)?.number;
  state = next;
  if (changed) render();
});
setInterval(() => {
  if (seenHold !== activeHold(state)?.number) render();
}, 500);
route();
transact(() => {}).then(({ state: latest }) => { state = latest; route(); }).catch(error => notice(error.message));
