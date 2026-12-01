// Funciones auxiliares compartidas por el controlador de equipos.

// Verificar identificadores positivos.
const esIdValido = (valor) => {
  return (
    (typeof valor === 'string' || typeof valor === 'number') &&
    /^[1-9]\d*$/.test(String(valor ?? '')) &&
    Number.isSafeInteger(Number(valor)) &&
    Number(valor) <= 2147483647
  );
};

// Comprobar acceso global.
const tieneAccesoGlobal = (usuario) => {
  return (
    String(usuario?.rol || '')
      .toLowerCase()
      .trim() === 'superadministrador'
  );
};

// Obtener ID del usuario autenticado.
const obtenerIdUsuario = (usuario) => {
  const idUsuario = Number(usuario?.idUsuario);

  if (!Number.isSafeInteger(idUsuario) || idUsuario <= 0) {
    return null;
  }

  return idUsuario;
};

// Agregar restricciones de laboratorio a consultas GET.
const agregarRestriccionAcceso = (condiciones, valores, usuario) => {
  const idUsuario = obtenerIdUsuario(usuario);

  if (!idUsuario) {
    return false;
  }

  if (tieneAccesoGlobal(usuario)) {
    return true;
  }

  valores.push(idUsuario);

  condiciones.push(`
    EXISTS (
      SELECT 1
      FROM public.usuario_sede us
      INNER JOIN public.usuario_laboratorio ul
        ON us.id_usuario_sede = ul.id_usuario_sede
      WHERE us.id_usuario = $${valores.length}
        AND us.id_sede = l.id_sede
        AND ul.id_sede = l.id_sede
        AND ul.id_laboratorio = e.id_laboratorio
    )
  `);

  return true;
};

// Convertir textos opcionales vacíos a NULL.
const textoOpcional = (valor) => {
  if (valor === undefined || valor === null || valor === '') {
    return null;
  }

  return typeof valor === 'string' ? valor.trim() || null : null;
};

// Consultar estado, rol y permiso actuales en PostgreSQL.
const consultarUsuarioActual = async (client, idUsuario) => {
  const resultado = await client.query(
    `SELECT
       u.id_usuario,
       u.activo,
       u.permiso_inventario,
       r.nombre AS rol
     FROM public.usuario u
     INNER JOIN public.rol r
       ON u.id_rol = r.id_rol
     WHERE u.id_usuario = $1
     LIMIT 1`,
    [idUsuario]
  );

  if (resultado.rowCount === 0) {
    return null;
  }

  return {
    activo: resultado.rows[0].activo === true,
    rol: resultado.rows[0].rol?.toLowerCase().trim(),
    permiso_inventario: resultado.rows[0].permiso_inventario,
  };
};

// Verificar asignación actual a un laboratorio.
const tieneAccesoLaboratorio = async (client, idUsuario, idLaboratorio, esSuperadministrador) => {
  const resultado = await client.query(
    `SELECT l.id_laboratorio
     FROM public.laboratorio l
     WHERE l.id_laboratorio = $1
       AND (
         $3::boolean
         OR EXISTS (
           SELECT 1
           FROM public.usuario_sede us
           INNER JOIN public.usuario_laboratorio ul
             ON us.id_usuario_sede = ul.id_usuario_sede
           WHERE us.id_usuario = $2
             AND us.id_sede = l.id_sede
             AND ul.id_sede = l.id_sede
             AND ul.id_laboratorio = l.id_laboratorio
         )
       )
     LIMIT 1`,
    [idLaboratorio, idUsuario, esSuperadministrador]
  );

  return resultado.rowCount > 0;
};

// Manejar errores comunes de PostgreSQL.
const responderErrorEscritura = (res, error, operacion) => {
  if (error.code === '23505') {
    return res.status(409).json({
      success: false,
      message: 'Ya existe un equipo con ese número de serie o placa institucional',
    });
  }

  if (error.code === '23503') {
    return res.status(400).json({
      success: false,
      message: 'La categoría, el estado o el laboratorio no existen',
    });
  }

  if (error.code === '23502' || error.code === '23514') {
    return res.status(400).json({
      success: false,
      message: 'Los datos enviados no cumplen las restricciones del sistema',
    });
  }

  console.error(`Error al ${operacion} equipo:`, error.message);

  return res.status(500).json({
    success: false,
    message: `Error interno al ${operacion} el equipo`,
  });
};

module.exports = {
  esIdValido,
  tieneAccesoGlobal,
  obtenerIdUsuario,
  agregarRestriccionAcceso,
  textoOpcional,
  consultarUsuarioActual,
  tieneAccesoLaboratorio,
  responderErrorEscritura,
};
