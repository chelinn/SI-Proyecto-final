const ingredient = (shape, light, base, shade) => ({ shape, light, base, shade });

const pistachio = ingredient('nut', '#e1d496', '#a2a358', '#5b6232');
const berry = ingredient('berry', '#757994', '#383249', '#191826');
const raspberry = ingredient('berry', '#c76983', '#973c55', '#551a38');
const brownie = ingredient('crumb', '#8c5744', '#513022', '#281618');
const cacao = ingredient('crumb', '#997260', '#573c35', '#211819');
const cookie = ingredient('crumb', '#ae8262', '#78553e', '#443025');
const coffee = ingredient('nut', '#a47756', '#644332', '#302019');
const cream = ingredient('drop', '#fff8e1', '#e9d8b9', '#bda383');

export const products = [
  {
    id: 'chocolate', name: 'Chocolate intenso 8 oz', price: 1600, stock: 7, category: 'Especiales',
    description: 'Crema de cacao, trozos de brownie y chocolate crujiente.',
    image: 'chocolate-intenso-foto-marca', model: 'chocolate', palette: ['#fff5ec', '#f2e3dc', '#f6ece5', '#e4c6bf'],
    ingredients: [brownie, cacao, cream],
  },
  {
    id: 'pistacho', name: 'Pistacho cremoso 8 oz', price: 1800, stock: 9, category: 'Especiales',
    description: 'Crema de pistacho, arándanos y pistachos triturados.',
    image: 'pistacho-cremoso', heroImage: 'pistacho-hero', model: 'pistacho',
    palette: ['#fcf9ec', '#f2f2e5', '#f7f3e9', '#dfe6cc'],
    ingredients: [pistachio, berry, pistachio, raspberry, cream],
  },
  {
    id: 'galleta', name: 'Galleta y crema 8 oz', price: 2400, stock: 5, category: 'Especiales',
    description: 'Crema suave con trozos de galleta y una cubierta de migas.',
    image: 'galleta-crema-foto-marca', model: 'galleta-crema', palette: ['#fff9ed', '#eee4d5', '#f7eee1', '#e5d7c7'],
    ingredients: [cookie, cacao, cream],
  },
  {
    id: 'tiramisu', name: 'Tiramisú de café 8 oz', price: 1800, stock: 0, category: 'Cuchareables',
    description: 'Capas suaves de crema y bizcocho al café, con cacao espolvoreado.',
    image: 'tiramisu-cafe-foto-marca', model: 'tiramisu', palette: ['#fff8ec', '#f1e4d5', '#f7eee4', '#e6ccb2'],
    ingredients: [coffee, cacao, cookie, cream],
  },
  {
    id: 'alfajor', name: 'Alfajor Pistacho 8 oz', price: 1800, stock: 6, category: 'Cuchareables',
    description: 'Suave, delicado y con el toque crujiente perfecto.',
    image: 'alfajor-pistacho',
  },
  {
    id: 'cookie-dip-clasica', name: 'Cookie Dip – Clásica 8 oz', price: 2450, stock: 10, reference: 10, category: 'Cuchareables',
    description: 'Galleta de centro cremoso de chocolate.',
    image: 'cookie-dip-clasica',
  },
  {
    id: 'cookie-dip-lucuma', name: 'Cookie Dip – Lúcuma 8 oz', price: 2450, stock: 10, reference: 10, category: 'Especiales',
    description: 'Galleta con centro cremoso de lúcuma.',
    image: 'cookie-dip-lucuma',
  },
  {
    id: 'cookie-dip-pistacho', name: 'Cookie Dip – Pistacho 8 oz', price: 2450, stock: 10, reference: 10, category: 'Cuchareables',
    description: 'Galleta rellena de crema de pistacho, con pistachos picados.',
    image: 'cookie-dip-pistacho',
  },
  {
    id: 'alfajor-cookies-cream', name: 'Alfajor de Cookies N Cream 12 oz', price: 2500, stock: 10, reference: 10, category: 'Cuchareables',
    description: 'Alfajor crujiente con manjar blanco de cookies n cream y migas de Oreo.',
    image: 'alfajor-cookies-cream',
  },
  {
    id: 'alfajor-fresas', name: 'Alfajor con fresas 12 oz', price: 2500, stock: 10, reference: 10, category: 'Especiales',
    description: 'Capas de alfajor crocante, fresas en trozos y manjar tradicional.',
    image: 'alfajor-fresas',
  },
  {
    id: 'delicia-mango', name: 'Delicia de mango 12 oz', price: 2500, stock: 10, reference: 10, category: 'Especiales',
    description: 'Postre ligero y cremoso con mango fresco.',
    image: 'delicia-mango',
  },
  {
    id: 'cuchareable-pack-6', name: 'Pack de 6 cuchareables de 8 oz', price: 14400, stock: 10, reference: 10, category: 'Packs',
    description: 'Arma tu caja de seis cuchareables de 8 oz. Puedes repetir sabores.',
    image: 'cuchareable-pack-6',
  },
  {
    id: 'terremoto-lucuma', name: 'Terremoto de lúcuma 12 oz', price: 2500, stock: 10, reference: 10, category: 'Cuchareables',
    description: 'Capas de mousse de lúcuma y crema con trozos de brownie.',
    image: 'terremoto-lucuma',
  },
  {
    id: 'torta-chocolate-nutella', name: 'Torta de chocolate con Nutella 12 oz', price: 2600, stock: 10, reference: 10, category: 'Cuchareables',
    description: 'Torta húmeda de chocolate rellena de fudge de olla y cubierta con Nutella.',
    image: 'torta-chocolate-nutella',
  },
];

export const productById = Object.fromEntries(products.map(product => [product.id, product]));
export const packId = 'cuchareable-pack-6';
export const packSize = 6;
export const packFlavors = ['chocolate', 'pistacho', 'tiramisu', 'alfajor', 'galleta'];
export const flavors = products.filter(product => product.model);
export const imageOf = product => 'assets/' + product.image + '.webp';
export const money = cents => 'S/ ' + (cents / 100).toFixed(2);
export const icon = name => '<svg aria-hidden="true"><use href="#i-' + name + '"/></svg>';
