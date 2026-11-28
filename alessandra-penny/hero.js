import { flavors, imageOf, money } from './products.js?v=fotos-marca';

const hero = document.querySelector('.hero');
const cards = document.querySelector('#flavor-cards');
const frame = document.querySelector('#product-frame');
const fallback = document.querySelector('#product-fallback');
const heroImage = document.querySelector('#hero-image');
const modelViewer = document.querySelector('#product-model');
const mode = document.querySelector('#view-mode');
const hint = document.querySelector('#product-hint');
const add = document.querySelector('#hero-add');
const center = document.querySelector('.hero-center');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const coarsePointer = matchMedia('(pointer: coarse)');
const positions = [[12,21,24],[83,17,21],[6,57,18],[89,46,29],[78,76,19],[18,80,25],[23,9,13],[75,8,14],[94,67,13],[8,39,12],[38,82,11],[64,22,15]];
const layers = ['.berries-container', '.berries-container-bg', '.leaves-container'].map(selector => hero.querySelector(selector));
const ingredients = positions.map(([x, y, size], index) => {
  const element = document.createElement('span');
  element.style.cssText = `left:${x}%;top:${y}%;--size:${size}px`;
  layers[index < 6 ? 0 : index < 9 ? 1 : 2].append(element);
  return { element, x, y, size, rotation: index * 36, rx: 0, ry: 0 };
});

let selected = 1;
let displayed = flavors[selected];
let isSwitching = false;
let transition;
let visible = true;
let modelReady = false;
let modelAvailable = false;
let preferModel = false;
let expectedModel = '';
let modelTimeout;
let raf = 0;
let drag = null;
let yaw = 0;
let pitch = 0;
const spin = { val: 0, blur: 0 };
const mouse = { x: 0, y: 0, active: false };
const currentMouse = { x: 0, y: 0 };
const themeVars = ['--bg-inner', '--bg-mid', '--bg-outer', '--halo'];
let getStock;

function paintIngredients(product) {
  for (const [index, item] of ingredients.entries()) {
    const style = product.ingredients[index % product.ingredients.length];
    item.element.className = 'ingredient ' + style.shape;
    for (const field of ['light', 'base', 'shade']) item.element.style.setProperty('--' + field, style[field]);
  }
}

function showMode() {
  const showModel = preferModel && modelReady;
  frame.classList.toggle('show-model', showModel);
  modelViewer.inert = !showModel;
  mode.hidden = !modelAvailable;
  mode.textContent = showModel ? 'Ver fotografía' : modelReady ? 'Ver en 3D' : 'Cargando 3D…';
  mode.disabled = !modelReady;
  hint.textContent = showModel ? 'Modelo 3D · Arrastra para girar' : 'Simulación interactiva · Arrastra para explorar';
}

function updateMedia(product) {
  displayed = product;
  heroImage.src = 'assets/' + (product.heroImage || product.image) + '.webp';
  heroImage.alt = product.id === 'pistacho' ? 'Vasito de pistacho con arándanos y cuchara' : product.name;
  heroImage.classList.toggle('flavor-photo', !product.heroImage);
  paintIngredients(product);
  yaw = 0;
  pitch = 0;
  if (product.model && customElements.get('model-viewer')) {
    const next = new URL('assets/' + product.model + '-hero.glb', document.baseURI).href;
    if (expectedModel !== next) {
      clearTimeout(modelTimeout);
      modelReady = false;
      modelAvailable = true;
      expectedModel = next;
      modelViewer.src = next;
      modelViewer.alt = 'Modelo 3D de ' + product.name;
      modelViewer.resetTurntableRotation?.();
      modelViewer.cameraOrbit = '0deg 72deg 105%';
      modelViewer.jumpCameraToGoal?.();
      modelTimeout = setTimeout(modelFailed, 8000);
    }
  }
  showMode();
}

function modelFailed() {
  clearTimeout(modelTimeout);
  modelReady = false;
  modelAvailable = false;
  if (document.activeElement === mode) fallback.focus();
  showMode();
}

function applySpin() {
  frame.style.filter = spin.blur > .1 ? `blur(${spin.blur}px)` : '';
  drawProduct(performance.now());
}

function switchFlavor(index) {
  if (index === selected) return;
  selected = index;
  updateSelection(true);
  const target = flavors[index];

  transition?.kill();
  const colors = Object.fromEntries(themeVars.map((name, i) => [name, target.palette[i]]));
  const gsap = window.gsap;
  if (!gsap || reducedMotion.matches) {
    for (const [name, value] of Object.entries(colors)) hero.style.setProperty(name, value);
    finishTransition(target);
    return;
  }

  isSwitching = true;
  const rect = center.getBoundingClientRect();
  const nextTurn = Math.floor(spin.val / 360 + 1) * 360;
  transition = gsap.timeline({ onComplete: () => finishTransition(target) });
  transition.to(hero, { ...colors, duration: 1.1, ease: 'power2.inOut' }, 0);
  transition.to(spin, { val: nextTurn, blur: 13, duration: .43, ease: 'power2.in', onUpdate: applySpin }, 0);
  for (const item of ingredients) {
    transition.to(item.element, {
      x: rect.width * (.5 - item.x / 100), y: rect.height * (.48 - item.y / 100),
      rotation: item.rotation + 55, scale: .12, opacity: 0, duration: .43, ease: 'power2.in',
    }, 0);
    transition.to(item.element, {
      x: 0, y: 0, rotation: item.rotation + 100, scale: 1, opacity: 1, duration: .72, ease: 'back.out(1.2)',
    }, .47);
  }
  transition.call(() => updateMedia(target), [], .43);
  transition.to(spin, { val: nextTurn + 360, blur: 0, duration: .72, ease: 'power2.out', onUpdate: applySpin }, .43);
}

function finishTransition(product) {
  if (displayed !== product) updateMedia(product);
  spin.val = spin.blur = 0;
  frame.style.filter = '';
  for (const item of ingredients) {
    item.rotation += 100;
    item.rx = item.ry = 0;
    item.element.style.opacity = '';
    item.element.style.transform = '';
  }
  isSwitching = false;
  if (!reducedMotion.matches) startLoop();
  else drawProduct(performance.now());
}

function drawProduct(time) {
  const drift = reducedMotion.matches ? 0 : Math.sin(time / 750) * 6;
  const rotateX = pitch - currentMouse.y * 19;
  const rotateY = yaw + currentMouse.x * 27 + spin.val;
  fallback.style.transform = `translateY(${drift}px) rotateX(${rotateX}deg) rotateY(${rotateY}deg)`;
  modelViewer.style.transform = `translate(${currentMouse.x * 12}px,${drift + currentMouse.y * 13}px)`;
  if (isSwitching && modelReady && preferModel) {
    modelViewer.cameraOrbit = `${spin.val + currentMouse.x * 32}deg ${72 + currentMouse.y * 12}deg 105%`;
    modelViewer.jumpCameraToGoal?.();
  }
}

function animate(time) {
  raf = 0;
  if (!visible || document.hidden || reducedMotion.matches) return;
  const rect = center.getBoundingClientRect();
  const dx = mouse.active ? (mouse.x - rect.left) / rect.width - .5 : 0;
  const dy = mouse.active ? (mouse.y - rect.top) / rect.height - .5 : 0;
  currentMouse.x += (Math.max(-.8, Math.min(.8, dx)) - currentMouse.x) * .055;
  currentMouse.y += (Math.max(-.8, Math.min(.8, dy)) - currentMouse.y) * .055;
  drawProduct(time);
  if (!isSwitching && modelReady && preferModel && !coarsePointer.matches && !drag) {
    const orbit = modelViewer.cameraOrbit;
    const offset = Math.round(currentMouse.x * 32);
    const elevation = 72 + Math.round(currentMouse.y * 12);
    const targetOrbit = `${offset}deg ${elevation}deg 105%`;
    if (!modelViewer.userHasRotated && orbit !== targetOrbit) {
      modelViewer.cameraOrbit = targetOrbit;
    }
  }

  for (const [i, layer] of layers.entries()) {
    const depth = [30, -25, -11][i];
    layer.style.transform = `translate(${currentMouse.x * depth}px,${currentMouse.y * depth}px)`;
  }
  if (!isSwitching) {
    for (const [i, item] of ingredients.entries()) {
      const diffX = rect.left + rect.width * item.x / 100 + item.size / 2 - mouse.x;
      const diffY = rect.top + rect.height * item.y / 100 + item.size / 2 - mouse.y;
      const distance = Math.hypot(diffX, diffY);
      const force = mouse.active && distance < 240 ? (240 - distance) / 240 : 0;
      item.rx += (diffX / Math.max(1, distance) * force * 45 - item.rx) * .1;
      item.ry += (diffY / Math.max(1, distance) * force * 45 - item.ry) * .1;
      item.rotation = (item.rotation + .13 + force * .75) % 360;
      const phase = time / (680 + i * 51) + i;
      item.element.style.transform = `translate(${item.rx + Math.cos(phase) * 5}px,${item.ry + Math.sin(phase) * 11}px) rotate(${item.rotation}deg)`;
    }
  }
  startLoop();
}

function startLoop() {
  if (!raf && visible && !document.hidden && !reducedMotion.matches) raf = requestAnimationFrame(animate);
}

function updateSelection(scroll = false) {
  const product = flavors[selected];
  document.querySelector('#flavor-index').textContent = `${selected + 1} / ${flavors.length}`;
  for (const card of cards.children) {
    const active = card.dataset.flavor === product.id;
    card.classList.toggle('active', active);
    card.setAttribute('aria-pressed', active);
    const stock = getStock(card.dataset.flavor);
    card.querySelector('.card-status').textContent = stock ? 'Disponible' : 'Agotado';
    if (active && scroll && cards.scrollWidth > cards.clientWidth) {
      const target = card.getBoundingClientRect().left - cards.getBoundingClientRect().left + cards.scrollLeft;
      cards.scrollTo({ left: target, behavior: reducedMotion.matches ? 'instant' : 'smooth' });
    }
  }
  const available = getStock(product.id) > 0;
  add.dataset[available ? 'add' : 'wait'] = product.id;
  delete add.dataset[available ? 'wait' : 'add'];
  add.lastElementChild.textContent = available ? 'Agregar al carrito' : 'Anotarme en la lista de espera';
}

export function initHero(stock) {
  getStock = stock;
  cards.innerHTML = flavors.map(product => `
    <button type="button" class="card" data-flavor="${product.id}" aria-pressed="false">
      <img src="${imageOf(product)}" alt="" width="51" height="51">
      <span class="card-info"><strong>${product.name}</strong><span>${money(product.price)} · <span class="card-status"></span></span></span>
    </button>`).join('');
  cards.addEventListener('click', event => {
    const card = event.target.closest('.card');
    if (card) switchFlavor(flavors.findIndex(product => product.id === card.dataset.flavor));
  });
  cards.addEventListener('keydown', event => {
    if (!['ArrowRight', 'ArrowLeft'].includes(event.key)) return;
    event.preventDefault();
    move(event.key === 'ArrowRight' ? 1 : -1);
    cards.children[selected].focus({ preventScroll: true });
  });
  const move = direction => switchFlavor((selected + direction + flavors.length) % flavors.length);
  document.querySelector('#prev-flavor').addEventListener('click', () => move(-1));
  document.querySelector('#next-flavor').addEventListener('click', () => move(1));

  modelViewer.addEventListener('load', () => {
    if (modelViewer.src !== expectedModel || !modelViewer.loaded) return;
    clearTimeout(modelTimeout);
    modelViewer.userHasRotated = false;
    modelAvailable = modelReady = true;
    showMode();
  });
  modelViewer.addEventListener('error', modelFailed);
  modelViewer.addEventListener('camera-change', event => {
    if (event.detail.source === 'user-interaction') modelViewer.userHasRotated = true;
  });
  customElements.whenDefined('model-viewer').then(() => updateMedia(displayed));
  mode.addEventListener('click', () => {
    preferModel = !preferModel;
    showMode();
  });

  hero.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse') return;
    Object.assign(mouse, { x: event.clientX, y: event.clientY, active: true });
  }, { passive: true });
  hero.addEventListener('pointerleave', () => { mouse.active = false; });
  fallback.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    fallback.setPointerCapture(event.pointerId);
  });
  fallback.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    yaw = Math.max(-38, Math.min(38, yaw + (event.clientX - drag.x) * .32));
    pitch = Math.max(-20, Math.min(20, pitch - (event.clientY - drag.y) * .25));
    drag.x = event.clientX;
    drag.y = event.clientY;
    drawProduct(performance.now());
  });
  fallback.addEventListener('lostpointercapture', () => { drag = null; });
  fallback.addEventListener('keydown', event => {
    const direction = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, 6], ArrowDown: [0, -6] }[event.key];
    if (!direction) return;
    event.preventDefault();
    yaw = Math.max(-38, Math.min(38, yaw + direction[0]));
    pitch = Math.max(-20, Math.min(20, pitch + direction[1]));
    drawProduct(performance.now());
  });
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) startLoop();
  }).observe(hero);
  document.addEventListener('visibilitychange', startLoop);
  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches) {
      currentMouse.x = currentMouse.y = 0;
      transition?.progress(1);
      for (const layer of layers) layer.style.transform = '';
      for (const item of ingredients) item.element.style.transform = '';
      drawProduct(performance.now());
    } else startLoop();
  });

  updateSelection();
  updateMedia(displayed);
  startLoop();
  return updateSelection;
}
