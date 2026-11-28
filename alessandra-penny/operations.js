import { products, productById, packId, packSize, packFlavors } from './products.js';

export const storageKey = 'alessandra-penny-demo-v1';
const originalReferences = { chocolate: 50, pistacho: 40, galleta: 40, tiramisu: 20, alfajor: 20 };
export const references = Object.fromEntries(products.map(({ id, reference }) => [id, reference ?? originalReferences[id] ?? 20]));
export const paymentMethods = ['Billetera digital', 'Tarjeta', 'Transferencia', 'Efectivo'];
export const walletPayment = 0;
export const cardPayment = 1;
const legacyTransferPayment = 2;
export const cashPayment = 3;
export const checkoutMethods = [walletPayment, cardPayment, cashPayment];
export const wallets = ['Yape', 'Plin'];

export function completedPayment(hold, { number = '', holder = '', cvv = '' } = {}) {
  const method = hold?.payment;
  if (method === cardPayment) {
    const digits = number.replace(/ /g, '');
    if (!/^\d{13,19}$/.test(digits) || !holder.trim() || !/^\d{3,4}$/.test(cvv)) return null;
    return { lastFour: digits.slice(-4) };
  }
  if (method === cashPayment) return {};
  const draft = hold?.paymentDrafts?.[walletPayment];
  if (method !== walletPayment || !wallets.includes(draft?.wallet) || !/^\d{3,12}$/.test(draft.operation || '')) return null;
  return { wallet: draft.wallet, operation: draft.operation };
}
export const entries = items => Object.entries(items).filter(([id, qty]) => Object.hasOwn(productById, id) && Number.isSafeInteger(qty) && qty > 0);
export const totalFor = items => entries(items).reduce((sum, [id, qty]) => sum + productById[id].price * qty, 0);
export const feeFor = (items, method) => entries(items).length && method === 'delivery' ? 800 : 0;
export const orderTotal = order => Number.isSafeInteger(order.total) ? order.total : totalFor(order.items) + feeFor(order.items, order.fulfillment);
export const journey = method => ['Pago confirmado', 'Recibido en cocina', 'En preparación', 'Pedido listo', ...(method === 'delivery' ? ['En camino'] : []), 'Entregado'];
export const orderCode = number => 'AP-' + String(number).padStart(4, '0');

export function readState() {
  let saved;
  try { saved = JSON.parse(localStorage.getItem(storageKey) || '{}'); }
  catch { saved = {}; }
  const state = {
    cart: {}, packs: [], favorites: [], later: [], orders: [], fulfillment: 'delivery', reservation: null,
    lots: [], movements: [], waiting: [], nextLot: 1, ...saved,
  };
  state.reference = { ...references, ...state.reference };
  state.balance ??= {};
  for (const { id, stock } of products) {
    state.balance[id] ??= Math.max(0, stock - state.orders.reduce((sum, order) => sum + ((order.stockItems || order.items)[id] || 0), 0));
  }
  if (state.reservation && !completePacks(state.reservation.items, state.reservation.packs || [])) state.reservation = null;
  if (state.reservation?.payment === legacyTransferPayment) state.reservation.payment = null;
  if (state.reservation?.paymentDrafts) {
    delete state.reservation.paymentDrafts[cardPayment];
    delete state.reservation.paymentDrafts[legacyTransferPayment];
  }
  state.nextOrder ??= state.orders.reduce((max, order) => Math.max(max, order.number), 0) + 1;
  if (state.reservation && !state.reservation.number) {
    state.reservation.number = state.nextOrder++;
    state.reservation.created = state.reservation.expires - 600000;
  }
  return state;
}

export async function transact(change) {
  if (!navigator.locks) throw new Error('Abre la demo desde localhost en un navegador compatible con Web Locks.');
  return navigator.locks.request(storageKey, () => {
    const state = readState();
    const before = localStorage.getItem(storageKey);
    const result = change(state);
    const after = JSON.stringify(state);
    if (after !== before) localStorage.setItem(storageKey, after);
    return { state, result };
  });
}

export const activeHold = state => state.reservation?.expires > Date.now() ? state.reservation : null;
export const reserved = (state, id) => {
  const hold = activeHold(state);
  return (hold?.stockItems || hold?.items)?.[id] || 0;
};
export const available = (state, id) => Math.max(0, state.balance[id] - reserved(state, id));
export const low = (state, id) => state.balance[id] * 5 < state.reference[id];
export const activeLot = (state, id) => state.lots.find(lot => lot.product === id && lot.status !== 'completed');

export function validPack(flavors) {
  if (!flavors || typeof flavors !== 'object' || Array.isArray(flavors)) return false;
  const quantities = Object.entries(flavors);
  return quantities.every(([id, qty]) => packFlavors.includes(id) && Number.isSafeInteger(qty) && qty > 0) &&
    quantities.reduce((total, [, qty]) => total + qty, 0) === packSize;
}

export function completePacks(items, packs) {
  return (items[packId] || 0) === packs.length && packs.every(pack => validPack(pack.flavors));
}

export function stockNeeded(items, packs) {
  const needed = { ...items };
  for (const { flavors } of packs) {
    for (const [id, qty] of entries(flavors)) needed[id] = (needed[id] || 0) + qty;
  }
  return needed;
}

export const packDescription = pack => entries(pack.flavors).map(([id, qty]) => `${qty} × ${productById[id].name}`).join(' · ');
export const orderProductName = (order, id) => id === packId && !order.packs?.length
  ? 'Cuchareable pack de 6 (12 oz)'
  : productById[id].name;

export function reserveCart(state) {
  if (activeHold(state) || !entries(state.cart).length || !completePacks(state.cart, state.packs)) return null;
  const stockItems = stockNeeded(state.cart, state.packs);
  if (entries(stockItems).some(([id, qty]) => qty > available(state, id))) return null;
  const created = Date.now();
  return state.reservation = {
    number: state.nextOrder++, items: { ...state.cart }, packs: structuredClone(state.packs), stockItems, fulfillment: state.fulfillment,
    payment: null, paymentDrafts: {}, created, expires: created + 600000,
  };
}

function moveStock(state, id, qty, type, source) {
  const before = state.balance[id];
  state.balance[id] += qty;
  state.movements.unshift({ product: id, qty, before, after: state.balance[id], type, source, at: Date.now() });
}

export function createLot(state, id, source = null) {
  if (!Object.hasOwn(productById, id) || !low(state, id) || activeLot(state, id)) return null;
  const lot = {
    number: state.nextLot++, product: id, qty: state.reference[id] - state.balance[id],
    balance: state.balance[id], reference: state.reference[id], source,
    status: 'generated', created: Date.now(), eta: null,
  };
  state.lots.unshift(lot);
  return lot;
}

export function payHold(state, number, card) {
  const hold = activeHold(state);
  const paymentDetails = completedPayment(hold, card);
  if (!hold || hold.number !== number || !paymentDetails) return null;
  const { items, packs = [], stockItems = items, fulfillment, payment } = hold;
  if (entries(stockItems).some(([id, qty]) => state.balance[id] < qty)) return null;
  const placed = Date.now();
  const order = { number, items, packs, stockItems, fulfillment, payment, paymentDetails, placed, total: totalFor(items) + feeFor(items, fulfillment), stage: 1, history: [placed, placed] };
  state.orders.unshift(order);
  for (const [id, qty] of entries(stockItems)) {
    moveStock(state, id, -qty, 'sale', number);
    createLot(state, id, number);
  }
  state.reservation = null;
  state.cart = {};
  state.packs = [];
  return order;
}

export function addStock(state, id, qty, lot = null) {
  if (!Object.hasOwn(productById, id) || !Number.isSafeInteger(qty) || qty < 1 ||
    !Number.isSafeInteger(state.balance[id] + qty) || activeLot(state, id) !== (lot || undefined) ||
    (lot && (lot.status !== 'production' || lot.qty !== qty))) return false;
  if (lot) {
    lot.status = 'completed';
    lot.received = Date.now();
  }
  moveStock(state, id, qty, lot ? 'received' : 'manual', lot?.number ?? null);
  return true;
}
