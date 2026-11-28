# Alessandra Penny

Ecommerce y dashboard operativo de demostración en HTML, CSS y JavaScript.

## Ejecutar

Abre una terminal en esta carpeta y ejecuta `python -m http.server 8080` (en Windows también puedes usar `py -m http.server 8080`). Abre [la página local](http://localhost:8080). El servidor HTTP permite cargar los módulos JavaScript y archivos GLB.

En la terminal de Codex para Windows puedes usar el Python incluido con el entorno si `python` o `py` no están instalados:

```powershell
$runtimePath = (Get-Command node).Source -replace 'node\\bin\\node.exe$', ''
& (Join-Path $runtimePath 'python/python.exe') -m http.server 8080 --bind 127.0.0.1
```

La página usa internet para las tipografías de Google Fonts, GSAP y `model-viewer`. Si falla alguno de esos servicios, se conservan los controles de compra, las fuentes de sistema, la composición interactiva por capas y el cambio de sabor. GSAP se encarga del giro, el desenfoque y el intercambio animado de ingredientes cuando está disponible.

Abre [la tienda](http://localhost:8080/) y [el dashboard](http://localhost:8080/dashboard.html) en dos pestañas del mismo navegador. Usa el mismo origen (por ejemplo, `localhost:8080` en ambas) y un navegador con Web Locks, como Edge o Chrome. Las operaciones se guardan en el navegador y se muestran en las dos pestañas.

## Archivos

- `index.html` y `styles.css` contienen la estructura y el diseño responsive.
- `products.js` centraliza precios en céntimos, categorías, stock inicial y recursos de cada sabor.
- `hero.js` contiene las funciones adaptadas `switchFlavor()` y `animate()`.
- `app.js` controla catálogo, favoritos, carrito, reservas y seguimiento.
- `dashboard.html`, `dashboard.css` y `dashboard.js` contienen las cinco vistas operativas.
- `operations.js` comparte stock, reservas, pagos simulados y reposiciones, y serializa las escrituras entre pestañas.
- `assets/` incluye la foto de referencia preparada como WebP, las imágenes de catálogo generadas, la fotografía editorial, el icono de marca y los cuatro prototipos GLB.
- `tools/build_models.py` permite regenerar los prototipos con Python y Pillow. Usa las fuentes Georgia y French Script del directorio de fuentes de Windows.

## Probar la compra

1. Agrega postres y abre el carrito. Cambia cantidades y alterna entre envío de prueba por S/ 8.00 y recojo gratis.
2. Usa «Probar un producto agotado» en el carrito para practicar con Tiramisú de café. Puedes sustituirlo, retirarlo o anotarte en la lista de espera. La lista registra interés localmente y no reserva unidades.
3. Valida stock y reserva. El plazo de diez minutos sigue contando al recargar. Al vencer o simular un pago fallido, las unidades se liberan y conservas el carrito.
4. Elige un método de pago simulado. En Tarjeta, escribe un número, nombres y CVV ficticios. El pedido conserva solo los últimos cuatro dígitos. En Billetera digital, elige Yape o Plin e ingresa el código de operación simulado. Ambos campos se recuperan al recargar mientras la reserva esté vigente. En Efectivo puedes confirmar directamente. En el dashboard, avanza la comanda desde **Cocina** y completa los envíos despachados desde **Pedidos**. La tienda refleja cada cambio en «Mis pedidos». El recojo omite «En camino».

## Probar la reposición

El catálogo incluye las tres Cookie Dip, cinco cuchareables individuales y el pack personalizable. El pack contiene seis porciones de 8 oz a elegir entre cinco sabores. Cada venta descuenta una caja y las seis unidades seleccionadas. El carrito y las comandas muestran la combinación por caja. Puedes editar la referencia de cada producto desde Inventario.

1. En **Inventario**, usa **Simular entrada** para ajustar un producto existente y consulta el movimiento. En una demo nueva, suma cuatro chocolates para que el saldo sea 11 de 50.
2. Compra dos chocolates y confirma el pago. El saldo queda en 9 de 50 (18 %) y se genera una orden por 41 unidades. El disparador usa el saldo físico y el umbral es estrictamente inferior al 20 %. Si el saldo bajo es anterior al pago, puedes generar el lote desde Inventario o Reposición.
3. En **Reposición**, programa el lote con una fecha y hora opcionales. El saldo se actualiza al pulsar **Recibir lote**. Para probar la lista de espera, programa y recibe el lote de tiramisú y verifica su disponibilidad en la tienda.

El navegador guarda los datos de demostración en la clave `alessandra-penny-demo-v1` de `localStorage`. En la primera apertura se conservan los datos existentes y se calcula el saldo inicial con las ventas anteriores. Para reiniciar la demo, borra los datos del sitio en el navegador. Cambiar de puerto u origen inicia un estado diferente.

## Recursos e integraciones pendientes

- Sustituye los prototipos GLB por los modelos de producción que apruebe la marca. La página abre con la foto en «Simulación interactiva» para priorizar la imagen de referencia. «Ver en 3D» activa el modelo GLB del sabor seleccionado cuando termina la carga.
- Reemplaza las fotos generadas de Alfajor Pistacho y preparación artesanal por fotografías aprobadas cuando estén disponibles. Las fotos de Chocolate intenso, Pistacho cremoso, Galleta y crema y Tiramisú de café proceden de los adjuntos.
- Completa los datos de contacto, WhatsApp, redes sociales, horarios, zonas de reparto y políticas con la información oficial.
- Conecta un backend para autenticar cuentas, consultar disponibilidad compartida, reservar y liberar stock de forma coordinada, cobrar con un proveedor de pagos y recibir actualizaciones de pedidos y reparto. La demo guarda estos datos localmente y usa métodos de pago ilustrativos.
