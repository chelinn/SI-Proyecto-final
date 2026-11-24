const CLAVE = "solicitudes";

const formulario = document.querySelector("#form-pago");
const mensaje = document.querySelector("#mensaje");
const lista = document.querySelector("#lista");
const buscar = document.querySelector("#buscar");
const almacenamiento = document.querySelector("#almacenamiento");
const contador = document.querySelector("#contador");

let solicitudes = cargarSolicitudes();

let siguienteId = solicitudes.reduce(
    (max, s) => Math.max(max, s.id), 0
) + 1;

function cargarSolicitudes() {
    try {
        const datos = JSON.parse(localStorage.getItem(CLAVE) || "[]");

        if (!Array.isArray(datos)) {
            throw new Error("Formato inválido");
        }

        almacenamiento.textContent = "Datos recuperados del navegador.";
        return datos;

    } catch {
        almacenamiento.textContent = "Error al recuperar datos.";
        return [];
    }
}

function guardarSolicitudes() {
    try {
        localStorage.setItem(CLAVE, JSON.stringify(solicitudes));
        almacenamiento.textContent = "Cambios guardados.";
        return true;
    } catch {
        almacenamiento.textContent = "Error al guardar datos.";
        return false;
    }
}

function validarTarjeta(tarjeta) {
    if (!/^\d{16}$/.test(tarjeta)) {
        return false;
    }

    let suma = 0;
    let duplicar = false;

    for (let i = tarjeta.length - 1; i >= 0; i--) {
        let digito = Number(tarjeta[i]);

        if (duplicar) {
            digito *= 2;

            if (digito > 9) {
                digito -= 9;
            }
        }

        suma += digito;
        duplicar = !duplicar;
    }

    return suma % 10 === 0;
}

formulario.addEventListener("submit", evento => {
    evento.preventDefault();

    const tarjeta = document.querySelector("#tarjeta").value.replace(/\s/g, "");
    const cvv = document.querySelector("#cvv").value;

    if (!validarTarjeta(tarjeta)) {
        mensaje.textContent = "Número de tarjeta no válido.";
        return;
    }

    if (!/^\d{3,4}$/.test(cvv)) {
        mensaje.textContent = "CVV no válido.";
        return;
    }

    solicitudes.push({
        id: siguienteId++,
        tipo: "Solicitud de pago",
        fecha: new Date().toISOString(),
        estado: "Pendiente"
    });

    mensaje.textContent = guardarSolicitudes()
        ? "Solicitud registrada correctamente."
        : "Solicitud registrada solo en memoria.";

    formulario.reset();
    buscar.value = "";
    mostrarSolicitudes();
});

function mostrarSolicitudes() {
    const consulta = buscar.value.trim().toLowerCase();

    const visibles = solicitudes.filter(s =>
        `${s.id} ${s.tipo} ${s.estado}`.toLowerCase().includes(consulta)
    );

    lista.replaceChildren();

    contador.textContent = `${solicitudes.length} registradas. ${visibles.length} visibles.`;

    if (visibles.length === 0) {
        lista.textContent = "No hay solicitudes que mostrar.";
        return;
    }

    visibles.forEach(s => {
        const fila = document.createElement("article");
        fila.className = "solicitud";

        const titulo = document.createElement("h3");
        titulo.textContent = `Solicitud de pago #${s.id}`;

        const fecha = document.createElement("p");
        fecha.textContent = `Fecha: ${new Date(s.fecha).toLocaleString()}`;

        const estado = document.createElement("p");
        estado.textContent = `Estado: ${s.estado}`;

        const atender = document.createElement("button");
        atender.textContent = s.estado === "Atendida" ? "Reabrir" : "Marcar atendida";

        atender.onclick = () => {
            s.estado = s.estado === "Atendida" ? "Pendiente" : "Atendida";
            guardarSolicitudes();
            mostrarSolicitudes();
        };

        const eliminar = document.createElement("button");
        eliminar.textContent = "Eliminar";
        eliminar.className = "eliminar";

        eliminar.onclick = () => {
            if (confirm("¿Eliminar esta solicitud?")) {
                solicitudes = solicitudes.filter(item => item.id !== s.id);
                guardarSolicitudes();
                mostrarSolicitudes();
            }
        };

        fila.append(titulo, fecha, estado, atender, eliminar);
        lista.append(fila);
    });
}

buscar.addEventListener("input", mostrarSolicitudes);

mostrarSolicitudes();
