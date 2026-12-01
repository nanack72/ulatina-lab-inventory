// Reglas y consultas auxiliares de mantenimientos (estados y evidencias).

const normalizarTexto = (texto) =>
  String(texto ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

const esEstadoBaja = (nombreEstado) => {
  const n = normalizarTexto(nombreEstado);
  return n.includes('baja') || n.includes('retirad') || n.includes('eliminad');
};

/**
 * Busca un estado en public.estado por nombre (insensible a mayúsculas/tildes).
 * Si se indica descripcionSiCrear y aún no existe en el catálogo, lo crea.
 */
const resolverEstadoPorNombre = async (client, nombreBuscado, descripcionSiCrear = null) => {
  const consulta = await client.query(
    `
        SELECT id_estado, nombre
        FROM public.estado
        WHERE LOWER(TRIM(nombre)) = LOWER(TRIM($1))
        LIMIT 1
        `,
    [nombreBuscado]
  );

  if (consulta.rowCount > 0) {
    return consulta.rows[0];
  }

  if (descripcionSiCrear) {
    const creado = await client.query(
      `
            INSERT INTO public.estado (nombre, descripcion)
            VALUES ($1, $2)
            ON CONFLICT DO NOTHING
            RETURNING id_estado, nombre
            `,
      [nombreBuscado, descripcionSiCrear]
    );

    if (creado.rowCount > 0) {
      return creado.rows[0];
    }

    const reintento = await client.query(
      `
            SELECT id_estado, nombre
            FROM public.estado
            WHERE LOWER(TRIM(nombre)) = LOWER(TRIM($1))
            LIMIT 1
            `,
      [nombreBuscado]
    );

    return reintento.rows[0] || null;
  }

  return null;
};

/**
 * Valida las evidencias fotográficas requeridas antes de marcar una orden
 * como Completado (RN14 y RU09):
 * - Correctivo: exige al menos una foto 'Antes' y una foto 'Después'.
 * - Preventivo: exige al menos una fotografía de evidencia.
 */
const validarEvidenciasParaCierre = async (client, idBitacora, tipoMantenimiento) => {
  const evidenciasRes = await client.query(
    `
        SELECT tipo_evidencia
        FROM public.evidencia_fotografica
        WHERE id_bitacora = $1
        `,
    [idBitacora]
  );

  const tipos = evidenciasRes.rows.map((fila) => normalizarTexto(fila.tipo_evidencia));

  if (normalizarTexto(tipoMantenimiento) === 'correctivo') {
    const faltantes = [];
    if (!tipos.includes('antes')) faltantes.push('Antes');
    if (!tipos.includes('despues')) faltantes.push('Después');

    if (faltantes.length > 0) {
      return {
        valido: false,
        mensaje: `Para finalizar un mantenimiento correctivo debe adjuntar evidencia fotográfica "Antes" y "Después". Faltan: ${faltantes.join(' y ')}.`,
      };
    }

    return { valido: true };
  }

  if (tipos.length === 0) {
    return {
      valido: false,
      mensaje:
        'Para finalizar una orden de mantenimiento debe adjuntar al menos una fotografía de evidencia.',
    };
  }

  return { valido: true };
};

/**
 * 1. REGISTRAR MANTENIMIENTO
 * POST /api/mantenimientos
 *
 * Registra una intervención técnica preventiva o correctiva.
 *
 * Si se solicita un cambio de estado del equipo, se realiza
 * una transacción que:
 * - Inserta la bitácora de mantenimiento.
 * - Actualiza el estado del equipo.
 * - Registra la trazabilidad mediante el trigger de PostgreSQL.
 *
 * Los usuarios no superadministradores deben tener acceso
 * al laboratorio al que pertenece el equipo.
 */

module.exports = {
  normalizarTexto,
  esEstadoBaja,
  resolverEstadoPorNombre,
  validarEvidenciasParaCierre,
};
