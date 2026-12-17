const MAX_PARTIDAS = 100;
const MAX_IMAGEN = 512 * 1024;
const MAX_IMAGENES = 2 * 1024 * 1024;
const ESTADOS = ['borrador', 'enviada', 'en_revision', 'devuelta', 'aprobada', 'remitida', 'cancelada'];

function errorSolicitud(message, status = 400) {
  return Object.assign(new Error(message), { status });
}
function entero(valor, campo = 'Identificador', max = 2147483647) {
  if (!['string', 'number'].includes(typeof valor) || !/^[1-9]\d*$/.test(String(valor))) {
    throw errorSolicitud(`${campo} no válido.`);
  }
  const n = Number(valor);
  if (!Number.isSafeInteger(n) || n > max) throw errorSolicitud(`${campo} no válido.`);
  return n;
}
function texto(valor, campo, max, requerido = false) {
  if (valor == null || valor === '') {
    if (requerido) throw errorSolicitud(`${campo} es obligatorio.`);
    return null;
  }
  if (typeof valor !== 'string') throw errorSolicitud(`${campo} debe ser texto.`);
  const t = valor.trim();
  if (t.includes('\0') || Array.from(t).length > max) throw errorSolicitud(`${campo} no válido o demasiado largo.`);
  if (!t && requerido) throw errorSolicitud(`${campo} es obligatorio.`);
  return t || null;
}
function decimal(valor, campo, escala, max, permiteCero) {
  if (!['string', 'number'].includes(typeof valor)) throw errorSolicitud(`${campo} no válido.`);
  const t = String(valor).trim();
  if (!new RegExp(`^\\d{1,10}(?:\\.\\d{1,${escala}})?$`).test(t)) {
    throw errorSolicitud(`${campo}: utilice un número con hasta ${escala} decimales.`);
  }
  const n = Number(t);
  if (!Number.isFinite(n) || n > max || (!permiteCero && n <= 0)) {
    throw errorSolicitud(`${campo} fuera del rango permitido.`);
  }
  return t;
}
function fecha(valor) {
  if (valor == null || valor === '') return null;
  if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    throw errorSolicitud('Fecha estimada: use AAAA-MM-DD.');
  }
  const d = new Date(`${valor}T00:00:00Z`);
  if (!Number.isFinite(d.getTime()) || d.toISOString().slice(0, 10) !== valor || valor < '2000-01-01' || valor > '2100-12-31') {
    throw errorSolicitud('Fecha estimada no válida.');
  }
  return valor;
}
function enlace(valor) {
  const t = texto(valor, 'Enlace', 2000);
  if (!t) return null;
  try {
    const u = new URL(t);
    if (!['https:', 'http:'].includes(u.protocol) || u.username || u.password) throw new Error();
    return t;
  } catch {
    throw errorSolicitud('El enlace debe ser una URL HTTP o HTTPS válida, sin credenciales.');
  }
}
function moneda(valor) {
  if (!['CRC', 'USD'].includes(valor)) throw errorSolicitud('Seleccione CRC o USD.');
  return valor;
}
function codigo(valor) {
  const t = texto(valor, 'Código de carrera', 12, true);
  if (!/^[A-Za-z0-9_-]+$/.test(t)) throw errorSolicitud('Código de carrera no válido.');
  return t;
}
function alcance(datos) {
  return {
    codigo_carrera: codigo(datos?.codigo_carrera),
    id_sede: entero(datos?.id_sede, 'Sede'),
    id_periodo: entero(datos?.id_periodo, 'Período'),
    moneda: moneda(datos?.moneda),
  };
}
function validarPartida(item) {
  if (!item || typeof item !== 'object' || Array.isArray(item)) throw errorSolicitud('Partida no válida.');
  return {
    curso: texto(item.curso, 'Curso', 150, true),
    objetivo: texto(item.objetivo, 'Objetivo', 2000, true),
    nombre_material: texto(item.nombre_material, 'Material', 255, true),
    unidad_medida: texto(item.unidad_medida, 'Unidad de medida', 60, true),
    cantidad: decimal(item.cantidad, 'Cantidad', 3, 1000000, false),
    precio_unitario: decimal(item.precio_unitario, 'Precio unitario', 2, 1000000000, true),
    proveedor: texto(item.proveedor, 'Proveedor', 200),
    fecha_estimada: fecha(item.fecha_estimada),
    enlace: enlace(item.enlace),
    observaciones: texto(item.observaciones, 'Observaciones', 2000),
  };
}
function validarLista(items) {
  if (!Array.isArray(items) || !items.length || items.length > MAX_PARTIDAS) {
    throw errorSolicitud(`Ingrese entre 1 y ${MAX_PARTIDAS} partidas.`);
  }
  return items.map((item, i) => {
    try {
      return validarPartida(item);
    } catch (error) {
      throw errorSolicitud(`Partida ${i + 1}: ${error.message}`);
    }
  });
}
// La autorización se vuelve a evaluar en el backend en cada transición.
function transicion(estado, destino, { editar, revisar, abierto }) {
  if (!ESTADOS.includes(destino)) throw errorSolicitud('Estado no válido.');
  if (editar && ['borrador', 'devuelta'].includes(estado)) {
    if (destino === 'cancelada') return;
    if (destino === 'enviada' && abierto) return;
  }
  if (revisar && (
    (estado === 'enviada' && ['en_revision', 'devuelta', 'aprobada'].includes(destino)) ||
    (estado === 'en_revision' && ['devuelta', 'aprobada'].includes(destino)) ||
    (estado === 'aprobada' && destino === 'remitida')
  )) return;
  throw errorSolicitud('No puede realizar este cambio de estado con sus permisos o el período actual.', 409);
}
function normalizar(t) {
  return String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}
const ROMANOS = ['', 'I', 'II', 'III'];
function nombrePeriodo(p) {
  return `${ROMANOS[p.cuatrimestre]} Cuatrimestre ${p.anio}`;
}
module.exports = { MAX_PARTIDAS, MAX_IMAGEN, MAX_IMAGENES, ESTADOS, errorSolicitud, entero, texto, decimal, fecha, moneda, codigo, alcance, validarPartida, validarLista, transicion, normalizar, nombrePeriodo };
