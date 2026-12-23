const pool = require('../config/database');
const {
  alcance, codigo, entero, texto, moneda, ESTADOS, errorSolicitud, transicion,
} = require('../utils/validacionMateriales');
const { prepararPartidas } = require('./materialesImagenes');

const PREFIJO = 'public.materiales_';
const ESTADOS_EDITABLES = ['borrador', 'devuelta'];
const CAMPOS = ['curso', 'objetivo', 'nombre_material', 'unidad_medida', 'cantidad', 'precio_unitario', 'proveedor', 'fecha_estimada', 'enlace', 'observaciones'];
const esAdmin = (usuario) => String(usuario?.rol || '').trim().toLowerCase() === 'superadministrador';
const actor = (usuario) => [esAdmin(usuario), usuario.idUsuario];
const condicionesAcceso = (columna) => `EXISTS (
  SELECT 1 FROM ${PREFIJO}acceso a WHERE a.id_usuario = $2
  AND a.codigo_carrera = s.codigo_carrera AND a.id_sede = s.id_sede AND a.${columna}
)`;
const PUEDE_REVISAR = `($1::boolean OR ${condicionesAcceso('puede_revisar')})`;
const PUEDE_EDITAR = `($1::boolean OR (s.id_usuario = $2 AND ${condicionesAcceso('puede_solicitar')}))`;
const PUEDE_VER = `(${PUEDE_REVISAR} OR ${PUEDE_EDITAR})`;
const JOINS = `FROM ${PREFIJO}solicitud s
  JOIN ${PREFIJO}periodo p ON p.id_periodo = s.id_periodo
  JOIN ${PREFIJO}carrera c ON c.codigo = s.codigo_carrera
  JOIN public.sede se ON se.id_sede = s.id_sede
  JOIN public.usuario u ON u.id_usuario = s.id_usuario`;
const COLUMNAS = `s.*, p.anio, p.cuatrimestre, p.abierto, c.nombre AS carrera, se.nombre AS sede,
  s.nombre_solicitante AS solicitante, u.nombre_completo AS creado_por, ${PUEDE_EDITAR} AS puede_editar, ${PUEDE_REVISAR} AS puede_revisar`;

async function transaccion(fn, lectura = false) {
  const cliente = await pool.connect();
  try {
    await cliente.query(lectura ? 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY' : 'BEGIN');
    const resultado = await fn(cliente);
    await cliente.query('COMMIT');
    return resultado;
  } catch (error) {
    try { await cliente.query('ROLLBACK'); } catch (rollbackError) { console.error('Rollback materiales:', rollbackError.message); }
    throw error;
  } finally {
    cliente.release();
  }
}

async function acceso(usuario) {
  if (esAdmin(usuario)) return { autorizado: true, es_admin: true, puede_revisar: true };
  const { rows } = await pool.query(`SELECT count(*)::integer AS cantidad, COALESCE(bool_or(puede_revisar), false) AS puede_revisar
    FROM ${PREFIJO}acceso WHERE id_usuario = $1`, [usuario.idUsuario]);
  return { autorizado: rows[0].cantidad > 0, es_admin: false, puede_revisar: rows[0].puede_revisar };
}

async function catalogos(usuario) {
  const [carreras, sedes, periodos, asignaciones] = await Promise.all([
    pool.query(`SELECT c.* FROM ${PREFIJO}carrera c WHERE $1::boolean OR EXISTS (
      SELECT 1 FROM ${PREFIJO}acceso a WHERE a.id_usuario = $2 AND a.codigo_carrera = c.codigo) ORDER BY c.nombre`, actor(usuario)),
    pool.query(`SELECT se.id_sede, se.nombre FROM public.sede se WHERE $1::boolean OR EXISTS (
      SELECT 1 FROM ${PREFIJO}acceso a WHERE a.id_usuario = $2 AND a.id_sede = se.id_sede) ORDER BY se.nombre`, actor(usuario)),
    pool.query(`SELECT * FROM ${PREFIJO}periodo ORDER BY anio DESC, cuatrimestre DESC`),
    pool.query(`SELECT codigo_carrera, id_sede, puede_solicitar, puede_revisar FROM ${PREFIJO}acceso WHERE id_usuario = $1`, [usuario.idUsuario]),
  ]);
  return { carreras: carreras.rows, sedes: sedes.rows, periodos: periodos.rows, asignaciones: asignaciones.rows, es_admin: esAdmin(usuario) };
}

async function verificarAlcance(cliente, usuario, datos, { escritura = true, bloquear = false } = {}) {
  const { rows } = await cliente.query(`SELECT c.codigo, c.nombre AS carrera, c.activo, se.nombre AS sede,
    p.anio, p.cuatrimestre, p.abierto FROM ${PREFIJO}carrera c CROSS JOIN public.sede se
    CROSS JOIN ${PREFIJO}periodo p WHERE c.codigo = $1 AND se.id_sede = $2 AND p.id_periodo = $3
    ${bloquear ? 'FOR SHARE OF c, p' : ''}`, [datos.codigo_carrera, datos.id_sede, datos.id_periodo]);
  if (!rows.length) throw errorSolicitud('Carrera, sede o período no válido.');
  if (!esAdmin(usuario)) {
    const permiso = await cliente.query(`SELECT puede_solicitar, puede_revisar FROM ${PREFIJO}acceso
      WHERE id_usuario = $1 AND codigo_carrera = $2 AND id_sede = $3 ${bloquear ? 'FOR SHARE' : ''}`,
      [usuario.idUsuario, datos.codigo_carrera, datos.id_sede]);
    if (escritura ? !permiso.rows[0]?.puede_solicitar : !permiso.rows[0]) {
      throw errorSolicitud('No tiene acceso a la carrera y sede seleccionadas.', 403);
    }
  }
  if (escritura && (!rows[0].abierto || !rows[0].activo)) {
    throw errorSolicitud('El período está cerrado o la carrera está inactiva.', 409);
  }
  return rows[0];
}

function filtros(usuario, query, soloRevisar = false) {
  const valores = actor(usuario);
  const condiciones = [soloRevisar ? PUEDE_REVISAR : PUEDE_VER];
  const agregar = (col, valor) => {
    valores.push(valor);
    condiciones.push(`${col} = $${valores.length}`);
  };
  if (query.id_periodo) agregar('s.id_periodo', entero(query.id_periodo, 'Período'));
  if (query.codigo_carrera) agregar('s.codigo_carrera', codigo(query.codigo_carrera));
  if (query.id_sede) agregar('s.id_sede', entero(query.id_sede, 'Sede'));
  if (query.moneda) agregar('s.moneda', moneda(query.moneda));
  if (query.estado) {
    if (!ESTADOS.includes(query.estado)) throw errorSolicitud('Estado no válido.');
    agregar('s.estado', query.estado);
  }
  if (query.q) {
    const q = texto(query.q, 'Búsqueda', 150);
    if (q) {
      valores.push(`%${q.replace(/[\\%_]/g, '\\$&')}%`);
      condiciones.push(`(s.nombre_solicitante ILIKE $${valores.length} OR u.nombre_completo ILIKE $${valores.length} OR c.nombre ILIKE $${valores.length} OR EXISTS (
        SELECT 1 FROM ${PREFIJO}detalle d WHERE d.id_solicitud = s.id_solicitud AND
        (d.nombre_material ILIKE $${valores.length} OR d.curso ILIKE $${valores.length})))`);
    }
  }
  return { valores, donde: `WHERE ${condiciones.join(' AND ')}` };
}

async function listar(usuario, query) {
  const pagina = query.pagina ? entero(query.pagina, 'Página', 1000000) : 1;
  const limite = query.limite === undefined ? 10 : entero(query.limite, 'Límite', 50);
  if (![10, 20, 50].includes(limite)) throw errorSolicitud('Límite no válido. Seleccione 10, 20 o 50.');
  const { valores, donde } = filtros(usuario, query);
  return transaccion(async (cliente) => {
    const cantidad = await cliente.query(`SELECT count(*)::integer AS total ${JOINS} ${donde}`, valores);
    const total = cantidad.rows[0].total;
    const actual = Math.min(pagina, Math.max(1, Math.ceil(total / limite)));
    const lista = await cliente.query(`SELECT ${COLUMNAS},
      (SELECT count(*)::integer FROM ${PREFIJO}detalle d WHERE d.id_solicitud = s.id_solicitud) AS partidas,
      (SELECT COALESCE(sum(d.precio_total), 0)::text FROM ${PREFIJO}detalle d WHERE d.id_solicitud = s.id_solicitud) AS monto
      ${JOINS} ${donde} ORDER BY s.actualizado_en DESC, s.id_solicitud DESC
      LIMIT ${limite} OFFSET $${valores.length + 1}`, [...valores, (actual - 1) * limite]);
    return { solicitudes: lista.rows, total, pagina: actual, limite };
  }, true);
}

async function consolidado(usuario, query) {
  const { valores, donde } = filtros(usuario, query);
  const { rows } = await pool.query(`SELECT s.codigo_carrera, c.nombre AS carrera, s.moneda,
    count(DISTINCT s.id_solicitud)::integer AS solicitudes,
    count(DISTINCT s.id_solicitud) FILTER (WHERE s.estado IN ('aprobada','remitida'))::integer AS aprobadas,
    COALESCE(sum(d.precio_total) FILTER (WHERE s.estado NOT IN ('borrador','cancelada')), 0)::text AS monto_solicitado,
    COALESCE(sum(d.precio_total) FILTER (WHERE s.estado IN ('aprobada','remitida')), 0)::text AS monto_aprobado
    ${JOINS} LEFT JOIN ${PREFIJO}detalle d ON d.id_solicitud = s.id_solicitud ${donde}
    GROUP BY s.codigo_carrera, c.nombre, s.moneda ORDER BY c.nombre, s.moneda`, valores);
  return rows;
}

async function buscarSolicitud(cliente, usuario, id, bloquear = false) {
  const { rows } = await cliente.query(`SELECT ${COLUMNAS} ${JOINS} WHERE s.id_solicitud = $3 AND ${PUEDE_VER}
    ${bloquear ? 'FOR UPDATE OF s' : ''}`, [...actor(usuario), id]);
  if (!rows.length) throw errorSolicitud('Solicitud no encontrada o no autorizada.', 404);
  const s = rows[0];
  if (bloquear) {
    // Bloquear la vigencia del permiso y del período durante la mutación.
    if (!esAdmin(usuario)) {
      const permiso = await cliente.query(`SELECT puede_solicitar, puede_revisar FROM ${PREFIJO}acceso
        WHERE id_usuario=$1 AND codigo_carrera=$2 AND id_sede=$3 FOR SHARE`, [usuario.idUsuario, s.codigo_carrera, s.id_sede]);
      s.puede_editar = Boolean(permiso.rows[0]?.puede_solicitar && s.id_usuario === usuario.idUsuario);
      s.puede_revisar = Boolean(permiso.rows[0]?.puede_revisar);
      if (!s.puede_editar && !s.puede_revisar) throw errorSolicitud('Solicitud no encontrada o no autorizada.', 404);
    }
    const periodo = await cliente.query(`SELECT abierto FROM ${PREFIJO}periodo WHERE id_periodo=$1 FOR SHARE`, [s.id_periodo]);
    s.abierto = periodo.rows[0].abierto;
  }
  return s;
}
function comprobarVersion(s, version) {
  if (s.version !== entero(version, 'Versión')) throw errorSolicitud('La solicitud cambió. Vuelva a abrirla antes de guardar.', 409);
}
function comprobarEdicion(s) {
  if (!s.puede_editar) throw errorSolicitud('No tiene permiso para editar esta solicitud.', 403);
  if (!s.abierto || !ESTADOS_EDITABLES.includes(s.estado)) throw errorSolicitud('Solo puede editar borradores o devoluciones de un período abierto.', 409);
}

async function partidas(cliente, id, incluirImagen = false) {
  const { rows } = await cliente.query(`SELECT id_detalle, orden, ${CAMPOS.filter(c => c !== 'fecha_estimada').join(', ')},
    fecha_estimada::text AS fecha_estimada, precio_total, (imagen IS NOT NULL) AS tiene_imagen
    ${incluirImagen ? ", replace(encode(imagen, 'base64'), E'\\n', '') AS imagen_base64" : ''}
    FROM ${PREFIJO}detalle WHERE id_solicitud = $1 ORDER BY orden`, [id]);
  return rows;
}
async function detalle(usuario, id) {
  return transaccion(async (cliente) => {
    const solicitud = await buscarSolicitud(cliente, usuario, id);
    const materiales = await partidas(cliente, id, true);
    const { rows: historial } = await cliente.query(`SELECT h.id_historial, h.accion, h.estado_anterior, h.estado_nuevo,
      h.version, h.comentario, (h.cambios IS NOT NULL) AS tiene_cambios,
      h.cambios - 'antes' - 'despues' AS resumen, h.creado_en, u.nombre_completo AS responsable
      FROM ${PREFIJO}historial h JOIN public.usuario u ON u.id_usuario = h.id_usuario
      WHERE h.id_solicitud = $1 ORDER BY h.version DESC LIMIT 50`, [id]);
    return { solicitud, materiales, historial };
  }, true);
}

async function detalleHistorial(usuario, id, idHistorial) {
  return transaccion(async (cliente) => {
    await buscarSolicitud(cliente, usuario, id);
    const { rows } = await cliente.query(`SELECT cambios FROM ${PREFIJO}historial WHERE id_solicitud=$1 AND id_historial=$2`, [id, idHistorial]);
    if (!rows.length) throw errorSolicitud('Evento no encontrado.', 404);
    return rows[0];
  }, true);
}
async function insertarPartidas(cliente, id, items) {
  const columnas = ['id_solicitud', 'orden', ...CAMPOS, 'imagen'];
  const valores = [];
  const grupos = items.map((item, i) => {
    const inicial = valores.length;
    valores.push(id, i + 1, ...CAMPOS.map(c => item[c]), item.imagen);
    return `(${columnas.map((_, j) => `$${inicial + j + 1}`).join(', ')})`;
  });
  await cliente.query(`INSERT INTO ${PREFIJO}detalle (${columnas.join(', ')}) VALUES ${grupos.join(', ')}`, valores);
}
async function registrarHistorial(cliente, id, usuario, accion, antes, despues, version, comentario = null, cambios = null) {
  await cliente.query(`INSERT INTO ${PREFIJO}historial (id_solicitud,id_usuario,accion,estado_anterior,estado_nuevo,version,comentario,cambios)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb)`, [id, usuario.idUsuario, accion, antes, despues, version, comentario, cambios ? JSON.stringify(cambios) : null]);
}
const resumenCambios = (antes, despues) => ({ partidas_antes: antes.length, partidas_despues: despues.length,
  antes: antes.map(d => Object.fromEntries([...CAMPOS, 'tiene_imagen'].map(k => [k, d[k]]))),
  despues: despues.map(d => ({ ...Object.fromEntries(CAMPOS.map(k => [k, d[k]])), tiene_imagen: Boolean(d.imagen) })) });

async function crear(usuario, body) {
  const datos = alcance(body);
  await verificarAlcance(pool, usuario, datos);
  const nombre = texto(esAdmin(usuario) ? (body.nombre_solicitante || usuario.nombre) : usuario.nombre, 'Nombre del solicitante', 150, true);
  const items = await prepararPartidas(body.materiales);
  return transaccion(async (cliente) => {
    await verificarAlcance(cliente, usuario, datos, { bloquear: true });
    const { rows } = await cliente.query(`INSERT INTO ${PREFIJO}solicitud (id_usuario,nombre_solicitante,codigo_carrera,id_sede,id_periodo,moneda)
      VALUES ($1,$2,$3,$4,$5,$6) RETURNING id_solicitud, version`, [usuario.idUsuario, nombre, datos.codigo_carrera, datos.id_sede, datos.id_periodo, datos.moneda]);
    const s = rows[0];
    await insertarPartidas(cliente, s.id_solicitud, items);
    await registrarHistorial(cliente, s.id_solicitud, usuario, 'creacion', null, 'borrador', 1, null, { partidas: items.length });
    return s;
  });
}
async function editar(usuario, id, body) {
  const previa = await buscarSolicitud(pool, usuario, id);
  comprobarEdicion(previa);
  comprobarVersion(previa, body.version);
  const items = await prepararPartidas(body.materiales);
  return transaccion(async (cliente) => {
    const s = await buscarSolicitud(cliente, usuario, id, true);
    comprobarEdicion(s);
    comprobarVersion(s, body.version);
    const antes = await partidas(cliente, id);
    await cliente.query(`DELETE FROM ${PREFIJO}detalle WHERE id_solicitud = $1`, [id]);
    await insertarPartidas(cliente, id, items);
    const version = s.version + 1;
    await cliente.query(`UPDATE ${PREFIJO}solicitud SET version=$2, actualizado_en=now() WHERE id_solicitud=$1`, [id, version]);
    await registrarHistorial(cliente, id, usuario, 'edicion', s.estado, s.estado, version, null, resumenCambios(antes, items));
    return { id_solicitud: id, version };
  });
}
async function cambiarEstado(usuario, id, body) {
  return transaccion(async (cliente) => {
    const s = await buscarSolicitud(cliente, usuario, id, true);
    comprobarVersion(s, body.version);
    const destino = body.estado;
    transicion(s.estado, destino, { editar: s.puede_editar, revisar: s.puede_revisar, abierto: s.abierto });
    const comentario = texto(body.comentario, 'Comentario', 2000, ['devuelta', 'cancelada'].includes(destino));
    const version = s.version + 1;
    await cliente.query(`UPDATE ${PREFIJO}solicitud SET estado=$2, version=$3, actualizado_en=now() WHERE id_solicitud=$1`, [id, destino, version]);
    await registrarHistorial(cliente, id, usuario, 'estado', s.estado, destino, version, comentario);
    return { id_solicitud: id, estado: destino, version };
  });
}

function exigirAdmin(usuario) {
  if (!esAdmin(usuario)) throw errorSolicitud('Se requiere el perfil Superadministrador.', 403);
}
// Deja constancia de quién cambió la configuración, dentro de la misma transacción del cambio.
async function registrarConfiguracion(cliente, usuario, entidad, accion, referencia, detalle = null) {
  await cliente.query(
    `INSERT INTO ${PREFIJO}configuracion_historial (id_usuario, entidad, accion, referencia, detalle)
     VALUES ($1, $2, $3, $4, $5::jsonb)`,
    [usuario.idUsuario, entidad, accion, referencia, detalle ? JSON.stringify(detalle) : null]
  );
}
async function guardarPeriodo(usuario, body, id) {
  exigirAdmin(usuario);
  if (typeof body.abierto !== 'boolean') throw errorSolicitud('Indique si el período está abierto.');
  if (id) {
    return transaccion(async (cliente) => {
      const { rows } = await cliente.query(
        `UPDATE ${PREFIJO}periodo SET abierto=$2 WHERE id_periodo=$1 RETURNING *`,
        [id, body.abierto]
      );
      if (!rows.length) throw errorSolicitud('Período no encontrado.', 404);
      const p = rows[0];
      await registrarConfiguracion(cliente, usuario, 'periodo', body.abierto ? 'abrir' : 'cerrar', `${p.anio}-C${p.cuatrimestre}`);
      return p;
    });
  }
  const anio = entero(body.anio, 'Año', 2100);
  if (anio < 2000) throw errorSolicitud('Año fuera del rango permitido.');
  const cuatrimestre = entero(body.cuatrimestre, 'Cuatrimestre', 3);
  return transaccion(async (cliente) => {
    const { rows } = await cliente.query(
      `INSERT INTO ${PREFIJO}periodo (anio,cuatrimestre,abierto) VALUES ($1,$2,$3) RETURNING *`,
      [anio, cuatrimestre, body.abierto]
    );
    await registrarConfiguracion(cliente, usuario, 'periodo', 'crear', `${anio}-C${cuatrimestre}`, { abierto: body.abierto });
    return rows[0];
  });
}
async function guardarCarrera(usuario, body, editarCodigo) {
  exigirAdmin(usuario);
  const c = codigo(editarCodigo || body.codigo);
  const nombre = texto(body.nombre, 'Nombre de carrera', 150, true);
  if (typeof body.activo !== 'boolean') throw errorSolicitud('Indique si la carrera está activa.');
  const sql = editarCodigo
    ? `UPDATE ${PREFIJO}carrera SET nombre=$2, activo=$3 WHERE codigo=$1 RETURNING *`
    : `INSERT INTO ${PREFIJO}carrera (codigo,nombre,activo) VALUES ($1,$2,$3) RETURNING *`;
  return transaccion(async (cliente) => {
    const { rows } = await cliente.query(sql, [c, nombre, body.activo]);
    if (!rows.length) throw errorSolicitud('Carrera no encontrada.', 404);
    await registrarConfiguracion(cliente, usuario, 'carrera', editarCodigo ? 'actualizar' : 'crear', c, { nombre, activo: body.activo });
    return rows[0];
  });
}
async function listarAccesos(usuario) {
  exigirAdmin(usuario);
  const [usuarios, accesos] = await Promise.all([
    pool.query('SELECT id_usuario, nombre_completo, correo_institucional FROM public.usuario WHERE activo ORDER BY nombre_completo'),
    pool.query(`SELECT a.*, u.nombre_completo AS usuario, c.nombre AS carrera, se.nombre AS sede
      FROM ${PREFIJO}acceso a JOIN public.usuario u ON u.id_usuario=a.id_usuario
      JOIN ${PREFIJO}carrera c ON c.codigo=a.codigo_carrera JOIN public.sede se ON se.id_sede=a.id_sede
      ORDER BY u.nombre_completo, c.nombre, se.nombre`),
  ]);
  return { usuarios: usuarios.rows, accesos: accesos.rows };
}
async function guardarAcceso(usuario, body) {
  exigirAdmin(usuario);
  const idUsuario = entero(body.id_usuario, 'Usuario');
  const carrera = codigo(body.codigo_carrera);
  const sede = entero(body.id_sede, 'Sede');
  const { puede_solicitar: solicitar, puede_revisar: revisar } = body;
  if (typeof solicitar !== 'boolean' || typeof revisar !== 'boolean' || (!solicitar && !revisar)) {
    throw errorSolicitud('Seleccione al menos un permiso.');
  }
  return transaccion(async (cliente) => {
    const { rows } = await cliente.query(
      `INSERT INTO ${PREFIJO}acceso (id_usuario,codigo_carrera,id_sede,puede_solicitar,puede_revisar)
       SELECT id_usuario,$2,$3,$4,$5 FROM public.usuario WHERE id_usuario=$1 AND activo
       ON CONFLICT (id_usuario,codigo_carrera,id_sede) DO UPDATE SET puede_solicitar=EXCLUDED.puede_solicitar, puede_revisar=EXCLUDED.puede_revisar
       RETURNING *, (xmax = 0) AS insertado`,
      [idUsuario, carrera, sede, solicitar, revisar]
    );
    if (!rows.length) throw errorSolicitud('Usuario no encontrado o inactivo.', 404);
    const { insertado, ...acceso } = rows[0];
    await registrarConfiguracion(cliente, usuario, 'acceso', insertado ? 'crear' : 'actualizar', `${idUsuario}/${carrera}/${sede}`, {
      puede_solicitar: solicitar,
      puede_revisar: revisar,
    });
    return acceso;
  });
}
async function quitarAcceso(usuario, params) {
  exigirAdmin(usuario);
  const idUsuario = entero(params.idUsuario, 'Usuario');
  const carrera = codigo(params.carrera);
  const sede = entero(params.idSede, 'Sede');
  await transaccion(async (cliente) => {
    const { rows } = await cliente.query(
      `DELETE FROM ${PREFIJO}acceso WHERE id_usuario=$1 AND codigo_carrera=$2 AND id_sede=$3 RETURNING puede_solicitar, puede_revisar`,
      [idUsuario, carrera, sede]
    );
    if (rows.length) await registrarConfiguracion(cliente, usuario, 'acceso', 'quitar', `${idUsuario}/${carrera}/${sede}`, rows[0]);
  });
}
async function historialConfiguracion(usuario) {
  exigirAdmin(usuario);
  const { rows } = await pool.query(
    `SELECT h.id_evento, h.entidad, h.accion, h.referencia, h.detalle, h.creado_en, u.nombre_completo AS responsable
     FROM ${PREFIJO}configuracion_historial h JOIN public.usuario u ON u.id_usuario = h.id_usuario
     ORDER BY h.creado_en DESC, h.id_evento DESC LIMIT 50`
  );
  return rows;
}

// Solo revisores autorizados pueden generar un consolidado remitible a Compras.
async function filasExportacion(usuario, query) {
  const id_periodo = entero(query.id_periodo, 'Período');
  const m = moneda(query.moneda);
  const { valores, donde } = filtros(usuario, { id_periodo, moneda: m, codigo_carrera: query.codigo_carrera, id_sede: query.id_sede }, true);
  const condicion = `${donde} AND s.estado IN ('aprobada','remitida')`;
  return transaccion(async (cliente) => {
    const periodo = await cliente.query(`SELECT * FROM ${PREFIJO}periodo WHERE id_periodo=$1`, [id_periodo]);
    if (!periodo.rows.length) throw errorSolicitud('Período no encontrado.', 404);
    const limite = await cliente.query(`SELECT count(*)::integer AS filas, COALESCE(sum(octet_length(d.imagen)),0)::bigint AS bytes
      ${JOINS} JOIN ${PREFIJO}detalle d ON d.id_solicitud=s.id_solicitud ${condicion}`, valores);
    if (!limite.rows[0].filas) throw errorSolicitud('No hay partidas aprobadas o remitidas dentro de su alcance.', 404);
    if (limite.rows[0].filas > 1000 || Number(limite.rows[0].bytes) > 20 * 1024 * 1024) {
      throw errorSolicitud('El consolidado supera 1000 partidas o 20 MB de imágenes. Filtre por carrera o sede.', 413);
    }
    const { rows } = await cliente.query(`SELECT c.codigo AS codigo_carrera, c.nombre AS carrera, s.id_solicitud,
      s.nombre_solicitante AS solicitante, se.nombre AS sede, p.anio,p.cuatrimestre,s.moneda, d.id_detalle, d.orden,
      ${CAMPOS.filter(c => c !== 'fecha_estimada').map(c => `d.${c}`).join(', ')}, d.precio_total, d.imagen,
      d.fecha_estimada::text AS fecha_estimada ${JOINS} JOIN ${PREFIJO}detalle d ON d.id_solicitud=s.id_solicitud
      ${condicion} ORDER BY c.nombre, se.nombre, s.id_solicitud, d.orden`, valores);
    return { periodo: periodo.rows[0], moneda: m, filas: rows };
  }, true);
}

module.exports = { acceso, catalogos, verificarAlcance, listar, consolidado, detalle, crear, editar, cambiarEstado,
  guardarPeriodo, guardarCarrera, listarAccesos, guardarAcceso, quitarAcceso, historialConfiguracion, filasExportacion, detalleHistorial, esAdmin };
