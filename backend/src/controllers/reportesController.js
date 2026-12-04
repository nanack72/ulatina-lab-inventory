const ExcelJS = require('exceljs');
const pool = require('../config/database');
const { tieneAccesoGlobal } = require('../utils/alcanceUsuario');

// Normalización consistente para comparar textos sin distinguir mayúsculas ni tildes.
const normalizarTexto = (texto) =>
  String(texto ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');

// Clasificación de estados alineada con Inventario e Inicio:
// evita contar "No operativo" o "Inoperativo" como operativo.
const esEstadoOperativo = (estado) => ['operativo', 'activo'].includes(normalizarTexto(estado));

const esEstadoMantenimiento = (estado) => {
  const n = normalizarTexto(estado);
  return /\bmantenimiento\b/.test(n) && !/^(no|sin)\b/.test(n);
};

const esEstadoDanado = (estado) => {
  const n = normalizarTexto(estado);
  return /\bdanad[oa]s?\b/.test(n) && !/^(no|sin)\b/.test(n);
};

// Filtro SQL para limitar la consulta a las sedes y laboratorios asignados al usuario.
const FILTRO_LABORATORIO_ASIGNADO = `
  EXISTS (
    SELECT 1
    FROM public.usuario_sede us
    INNER JOIN public.usuario_laboratorio ul
      ON us.id_usuario_sede = ul.id_usuario_sede
    WHERE us.id_usuario = $1
      AND us.id_sede = l.id_sede
      AND ul.id_sede = l.id_sede
      AND ul.id_laboratorio = l.id_laboratorio
  )
`;

// Únicamente el Superadministrador tiene vista global; los demás roles ven solo sus laboratorios asignados.
const alcanceUsuario = (usuario) => {
  if (tieneAccesoGlobal(usuario)) {
    return { condicion: 'TRUE', params: [] };
  }

  return {
    condicion: FILTRO_LABORATORIO_ASIGNADO,
    params: [Number(usuario?.idUsuario)],
  };
};

const MAX_INT_PG = 2147483647;

const falloFiltro = (message) => Object.assign(new Error(message), { status: 400 });

const parsearIdOpcional = (valor, etiqueta) => {
  if (valor === undefined || valor === null || valor === '') return null;
  if (
    !['string', 'number'].includes(typeof valor) ||
    !/^[1-9]\d*$/.test(String(valor).trim()) ||
    Number(valor) > MAX_INT_PG
  ) {
    throw falloFiltro(`Seleccione un valor válido para ${etiqueta}.`);
  }
  return Number(valor);
};

const parsearFechaOpcional = (valor, etiqueta) => {
  if (valor === undefined || valor === null || valor === '') return null;
  if (typeof valor !== 'string') {
    throw falloFiltro(`Fecha ${etiqueta} inválida. Use AAAA-MM-DD.`);
  }
  const limpia = valor.trim();
  if (!limpia) return null;
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(limpia) ||
    !Number.isFinite(Date.parse(limpia)) ||
    new Date(limpia).toISOString().slice(0, 10) !== limpia
  ) {
    throw falloFiltro(`Fecha ${etiqueta} inválida. Use AAAA-MM-DD.`);
  }
  return limpia;
};

const parsearFiltrosExportacion = (query = {}) => {
  const idSede = parsearIdOpcional(query.id_sede, 'sede');
  const idLaboratorio = parsearIdOpcional(query.id_laboratorio, 'laboratorio');
  const fechaDesde = parsearFechaOpcional(query.fecha_desde, 'inicial');
  const fechaHasta = parsearFechaOpcional(query.fecha_hasta, 'final');

  if (fechaDesde && fechaHasta && fechaDesde > fechaHasta) {
    throw falloFiltro('La fecha inicial no puede ser posterior a la final.');
  }

  return { idSede, idLaboratorio, fechaDesde, fechaHasta };
};

// Consulta de inventario con su laboratorio, categoría y estado.
const consultarInventario = async (usuario, filtros = {}) => {
  const { condicion, params } = alcanceUsuario(usuario);
  const condiciones = [condicion];
  const valores = [...params];

  if (filtros.idSede !== null && filtros.idSede !== undefined) {
    valores.push(filtros.idSede);
    condiciones.push(`l.id_sede = $${valores.length}`);
  }

  if (filtros.idLaboratorio !== null && filtros.idLaboratorio !== undefined) {
    valores.push(filtros.idLaboratorio);
    condiciones.push(`l.id_laboratorio = $${valores.length}`);
  }

  const resultado = await pool.query(
    `SELECT
       e.id_equipo,
       e.placa_institucional,
       e.numero_serie,
       e.nombre,
       e.marca,
       e.modelo,
       e.anio,
       c.nombre AS categoria,
       es.nombre AS estado,
       l.codigo AS codigo_laboratorio,
       l.nombre AS laboratorio,
       s.nombre AS sede,
       e.ubicacion_detalle
     FROM (SELECT * FROM public.equipo WHERE eliminado_en IS NULL) e
     INNER JOIN public.laboratorio l ON e.id_laboratorio = l.id_laboratorio
     INNER JOIN public.sede s ON l.id_sede = s.id_sede
     INNER JOIN public.categoria c ON e.id_categoria = c.id_categoria
     INNER JOIN public.estado es ON e.id_estado = es.id_estado
     WHERE ${condiciones.join(' AND ')}
     ORDER BY s.nombre, l.codigo, e.nombre, e.id_equipo`,
    valores
  );

  return resultado.rows;
};

// Consulta de intervenciones técnicas (bitácora de mantenimientos).
const consultarMantenimientos = async (usuario, filtrosOIdLab = null) => {
  const filtros =
    typeof filtrosOIdLab === 'number'
      ? { idLaboratorio: filtrosOIdLab }
      : filtrosOIdLab && typeof filtrosOIdLab === 'object'
        ? filtrosOIdLab
        : {};

  const { condicion, params } = alcanceUsuario(usuario);
  const condiciones = [condicion];
  const valores = [...params];

  if (filtros.idSede !== null && filtros.idSede !== undefined) {
    valores.push(filtros.idSede);
    condiciones.push(`l.id_sede = $${valores.length}`);
  }

  if (filtros.idLaboratorio !== null && filtros.idLaboratorio !== undefined) {
    valores.push(filtros.idLaboratorio);
    condiciones.push(`l.id_laboratorio = $${valores.length}`);
  }

  if (filtros.fechaDesde) {
    valores.push(`${filtros.fechaDesde}T00:00:00-06:00`);
    condiciones.push(`bm.fecha_mantenimiento >= $${valores.length}::timestamptz`);
  }

  if (filtros.fechaHasta) {
    valores.push(`${filtros.fechaHasta}T23:59:59.999999-06:00`);
    condiciones.push(`bm.fecha_mantenimiento <= $${valores.length}::timestamptz`);
  }

  const resultado = await pool.query(
    `SELECT
       bm.id_bitacora,
       bm.fecha_mantenimiento,
       bm.tipo_mantenimiento,
       bm.estado_mantenimiento,
       bm.motivo_falla,
       bm.descripcion_trabajo,
       bm.horas_invertidas,
       u.nombre_completo AS tecnico,
       e.id_equipo,
       e.placa_institucional,
       e.nombre AS nombre_equipo,
       l.id_laboratorio,
       l.codigo AS codigo_laboratorio,
       l.nombre AS laboratorio,
       s.nombre AS sede
     FROM public.bitacora_mantenimiento bm
     INNER JOIN public.equipo e ON bm.id_equipo = e.id_equipo
     INNER JOIN public.laboratorio l ON e.id_laboratorio = l.id_laboratorio
     INNER JOIN public.sede s ON l.id_sede = s.id_sede
     INNER JOIN public.usuario u ON bm.id_usuario_tecnico = u.id_usuario
     WHERE ${condiciones.join(' AND ')}
     ORDER BY bm.fecha_mantenimiento DESC, bm.id_bitacora DESC`,
    valores
  );

  return resultado.rows;
};

// Consulta de reportes de incidencias técnicas.
const consultarIncidencias = async (usuario, filtros = {}) => {
  const { condicion, params } = alcanceUsuario(usuario);
  const condiciones = [condicion];
  const valores = [...params];

  if (filtros.idSede !== null && filtros.idSede !== undefined) {
    valores.push(filtros.idSede);
    condiciones.push(`l.id_sede = $${valores.length}`);
  }

  if (filtros.idLaboratorio !== null && filtros.idLaboratorio !== undefined) {
    valores.push(filtros.idLaboratorio);
    condiciones.push(`l.id_laboratorio = $${valores.length}`);
  }

  if (filtros.fechaDesde) {
    valores.push(`${filtros.fechaDesde}T00:00:00-06:00`);
    condiciones.push(`ir.fecha_reporte >= $${valores.length}::timestamptz`);
  }

  if (filtros.fechaHasta) {
    valores.push(`${filtros.fechaHasta}T23:59:59.999999-06:00`);
    condiciones.push(`ir.fecha_reporte <= $${valores.length}::timestamptz`);
  }

  const resultado = await pool.query(
    `SELECT
       ir.id_incidencia,
       ir.fecha_reporte,
       ir.titulo,
       ir.descripcion_falla,
       ir.prioridad,
       ir.estado_incidencia,
       u.nombre_completo AS reportado_por,
       e.id_equipo,
       e.placa_institucional,
       e.nombre AS nombre_equipo,
       l.id_laboratorio,
       l.codigo AS codigo_laboratorio,
       l.nombre AS laboratorio,
       s.nombre AS sede
     FROM public.incidencia_reporte ir
     INNER JOIN public.equipo e ON ir.id_equipo = e.id_equipo
     INNER JOIN public.laboratorio l ON e.id_laboratorio = l.id_laboratorio
     INNER JOIN public.sede s ON l.id_sede = s.id_sede
     INNER JOIN public.usuario u ON ir.id_usuario_reporta = u.id_usuario
     WHERE ${condiciones.join(' AND ')}
     ORDER BY ir.fecha_reporte DESC, ir.id_incidencia DESC`,
    valores
  );

  return resultado.rows;
};

const UMBRAL_FALLA_RECURRENTE = 2;

// Consulta de fallas frecuentes (correctivos + incidencias no descartadas) agrupadas por equipo y laboratorio (RF26 / RU10).
const consultarFallasFrecuentes = async (usuario, filtros = {}) => {
  const { condicion, params } = alcanceUsuario(usuario);
  const condicionesEquipo = [condicion];
  const valores = [...params];

  if (filtros.idSede !== null && filtros.idSede !== undefined) {
    valores.push(filtros.idSede);
    condicionesEquipo.push(`l.id_sede = $${valores.length}`);
  }

  if (filtros.idLaboratorio !== null && filtros.idLaboratorio !== undefined) {
    valores.push(filtros.idLaboratorio);
    condicionesEquipo.push(`l.id_laboratorio = $${valores.length}`);
  }

  let filtroFechaMant = '';
  let filtroFechaInc = '';

  if (filtros.fechaDesde) {
    valores.push(`${filtros.fechaDesde}T00:00:00-06:00`);
    const idxDesde = valores.length;
    filtroFechaMant += ` AND bm.fecha_mantenimiento >= $${idxDesde}::timestamptz`;
    filtroFechaInc += ` AND ir.fecha_reporte >= $${idxDesde}::timestamptz`;
  }

  if (filtros.fechaHasta) {
    valores.push(`${filtros.fechaHasta}T23:59:59.999999-06:00`);
    const idxHasta = valores.length;
    filtroFechaMant += ` AND bm.fecha_mantenimiento <= $${idxHasta}::timestamptz`;
    filtroFechaInc += ` AND ir.fecha_reporte <= $${idxHasta}::timestamptz`;
  }

  const resultado = await pool.query(
    `WITH equipos_alcance AS (
       SELECT
         e.id_equipo,
         e.placa_institucional,
         e.nombre,
         e.anio,
         es.nombre AS estado,
         l.id_laboratorio,
         l.id_sede,
         l.codigo AS codigo_laboratorio,
         l.nombre AS laboratorio,
         s.nombre AS sede
       FROM (SELECT * FROM public.equipo WHERE eliminado_en IS NULL) e
       INNER JOIN public.laboratorio l ON e.id_laboratorio = l.id_laboratorio
       INNER JOIN public.sede s ON l.id_sede = s.id_sede
       INNER JOIN public.estado es ON e.id_estado = es.id_estado
       WHERE ${condicionesEquipo.join(' AND ')}
     ),
     correctivos_por_equipo AS (
       SELECT
         bm.id_equipo,
         COUNT(*)::int AS correctivos,
         MAX(bm.fecha_mantenimiento) AS ultima_correctivo
       FROM public.bitacora_mantenimiento bm
       INNER JOIN equipos_alcance ea ON ea.id_equipo = bm.id_equipo
       WHERE LOWER(TRIM(bm.tipo_mantenimiento)) = 'correctivo'
         ${filtroFechaMant}
       GROUP BY bm.id_equipo
     ),
     incidencias_por_equipo AS (
       SELECT
         ir.id_equipo,
         COUNT(*)::int AS incidencias,
         MAX(ir.fecha_reporte) AS ultima_incidencia
       FROM public.incidencia_reporte ir
       INNER JOIN equipos_alcance ea ON ea.id_equipo = ir.id_equipo
       WHERE LOWER(TRIM(COALESCE(ir.estado_incidencia, ''))) <> 'descartada'
         ${filtroFechaInc}
       GROUP BY ir.id_equipo
     )
     SELECT
       ea.id_equipo,
       ea.placa_institucional,
       ea.nombre,
       ea.anio,
       ea.estado,
       ea.id_sede,
       ea.sede,
       ea.id_laboratorio,
       ea.codigo_laboratorio,
       ea.laboratorio,
       COALESCE(c.correctivos, 0)::int AS correctivos,
       COALESCE(i.incidencias, 0)::int AS incidencias,
       (COALESCE(c.correctivos, 0) + COALESCE(i.incidencias, 0))::int AS total_fallas,
       CASE
         WHEN c.ultima_correctivo IS NULL THEN i.ultima_incidencia
         WHEN i.ultima_incidencia IS NULL THEN c.ultima_correctivo
         WHEN c.ultima_correctivo >= i.ultima_incidencia THEN c.ultima_correctivo
         ELSE i.ultima_incidencia
       END AS ultima_falla
     FROM equipos_alcance ea
     LEFT JOIN correctivos_por_equipo c ON c.id_equipo = ea.id_equipo
     LEFT JOIN incidencias_por_equipo i ON i.id_equipo = ea.id_equipo
     WHERE (COALESCE(c.correctivos, 0) + COALESCE(i.incidencias, 0)) > 0
     ORDER BY total_fallas DESC, correctivos DESC, ultima_falla DESC NULLS LAST, ea.id_equipo ASC`,
    valores
  );

  const porEquipo = resultado.rows.map((fila) => ({
    ...fila,
    correctivos: Number(fila.correctivos) || 0,
    incidencias: Number(fila.incidencias) || 0,
    total_fallas: Number(fila.total_fallas) || 0,
    recurrente: (Number(fila.total_fallas) || 0) >= UMBRAL_FALLA_RECURRENTE,
  }));

  const mapaLabs = new Map();
  let totalCorrectivos = 0;
  let totalIncidencias = 0;
  let equiposRecurrentes = 0;

  for (const eq of porEquipo) {
    totalCorrectivos += eq.correctivos;
    totalIncidencias += eq.incidencias;
    if (eq.recurrente) equiposRecurrentes += 1;

    const existente = mapaLabs.get(eq.id_laboratorio);
    if (existente) {
      existente.correctivos += eq.correctivos;
      existente.incidencias += eq.incidencias;
      existente.total_fallas += eq.total_fallas;
      existente.equipos_afectados += 1;
      if (eq.recurrente) existente.equipos_recurrentes += 1;
    } else {
      mapaLabs.set(eq.id_laboratorio, {
        id_laboratorio: eq.id_laboratorio,
        id_sede: eq.id_sede,
        codigo: eq.codigo_laboratorio,
        nombre: eq.laboratorio,
        sede: eq.sede,
        correctivos: eq.correctivos,
        incidencias: eq.incidencias,
        total_fallas: eq.total_fallas,
        equipos_afectados: 1,
        equipos_recurrentes: eq.recurrente ? 1 : 0,
      });
    }
  }

  const porLaboratorio = Array.from(mapaLabs.values()).sort(
    (a, b) =>
      b.total_fallas - a.total_fallas ||
      b.equipos_afectados - a.equipos_afectados ||
      String(a.codigo).localeCompare(String(b.codigo))
  );

  return {
    umbral_recurrente: UMBRAL_FALLA_RECURRENTE,
    resumen: {
      total_fallas: totalCorrectivos + totalIncidencias,
      total_correctivos: totalCorrectivos,
      total_incidencias: totalIncidencias,
      equipos_con_fallas: porEquipo.length,
      equipos_recurrentes: equiposRecurrentes,
      laboratorios_afectados: porLaboratorio.length,
    },
    por_laboratorio: porLaboratorio,
    por_equipo: porEquipo,
  };
};

// 1. RESUMEN GENERAL
// GET /api/reportes/resumen-general

const obtenerResumenGeneral = async (req, res) => {
  try {
    const { condicion, params } = alcanceUsuario(req.usuario);

    const [totalRes, estadosRes, tiposRes, labsRes] = await Promise.all([
      pool.query(
        `SELECT COUNT(*)::int AS total
         FROM (SELECT * FROM public.equipo WHERE eliminado_en IS NULL) e
         INNER JOIN public.laboratorio l ON e.id_laboratorio = l.id_laboratorio
         WHERE ${condicion}`,
        params
      ),
      pool.query(
        `SELECT es.nombre AS estado, COUNT(*)::int AS cantidad
         FROM (SELECT * FROM public.equipo WHERE eliminado_en IS NULL) e
         INNER JOIN public.laboratorio l ON e.id_laboratorio = l.id_laboratorio
         INNER JOIN public.estado es ON e.id_estado = es.id_estado
         WHERE ${condicion}
         GROUP BY es.nombre
         ORDER BY cantidad DESC, es.nombre`,
        params
      ),
      pool.query(
        `SELECT bm.tipo_mantenimiento AS tipo, COUNT(*)::int AS cantidad
         FROM public.bitacora_mantenimiento bm
         INNER JOIN public.equipo e ON bm.id_equipo = e.id_equipo
         INNER JOIN public.laboratorio l ON e.id_laboratorio = l.id_laboratorio
         WHERE ${condicion}
         GROUP BY bm.tipo_mantenimiento`,
        params
      ),
      pool.query(
        `SELECT
           l.id_laboratorio,
           l.id_sede,
           l.codigo,
           l.nombre,
           COUNT(e.id_equipo)::int AS cantidad_equipos
         FROM public.laboratorio l
         LEFT JOIN public.equipo e ON e.id_laboratorio = l.id_laboratorio AND e.eliminado_en IS NULL
         WHERE ${condicion}
         GROUP BY l.id_laboratorio, l.id_sede, l.codigo, l.nombre
         ORDER BY cantidad_equipos DESC, l.codigo`,
        params
      ),
    ]);

    const porEstado = estadosRes.rows;

    // Sumar por familia de estado sin falsos positivos (ej. "No operativo" != "Operativo").
    const sumarEstado = (predicado) =>
      porEstado.filter((f) => predicado(f.estado)).reduce((acc, f) => acc + f.cantidad, 0);

    const contarTipo = (tipo) =>
      tiposRes.rows.find((f) => (f.tipo || '').toLowerCase() === tipo)?.cantidad || 0;

    const preventivos = contarTipo('preventivo');
    const correctivos = contarTipo('correctivo');

    return res.status(200).json({
      success: true,
      data: {
        total_equipos: totalRes.rows[0].total,
        equipos_por_estado: {
          operativo: sumarEstado(esEstadoOperativo),
          en_mantenimiento: sumarEstado(esEstadoMantenimiento),
          danado: sumarEstado(esEstadoDanado),
          detalle: porEstado,
        },
        mantenimientos: {
          preventivos,
          correctivos,
          total: preventivos + correctivos,
        },
        equipos_por_laboratorio: labsRes.rows,
      },
    });
  } catch (error) {
    console.error('Error en resumen general:', error.message);

    return res.status(500).json({
      success: false,
      message: 'Error al generar el resumen general',
    });
  }
};

// 2. MANTENIMIENTOS POR LABORATORIO
// GET /api/reportes/mantenimientos-laboratorio/:id_laboratorio

const obtenerMantenimientosPorLaboratorio = async (req, res) => {
  try {
    const { id_laboratorio } = req.params;

    if (!/^[1-9]\d*$/.test(id_laboratorio)) {
      return res.status(400).json({
        success: false,
        message: 'El identificador del laboratorio no es válido',
      });
    }

    const idLaboratorio = Number(id_laboratorio);

    const laboratorio = await pool.query(
      `SELECT id_laboratorio, codigo, nombre
       FROM public.laboratorio
       WHERE id_laboratorio = $1`,
      [idLaboratorio]
    );

    if (laboratorio.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: 'Laboratorio no encontrado',
      });
    }

    const filas = await consultarMantenimientos(req.usuario, idLaboratorio);

    return res.status(200).json({
      success: true,
      laboratorio: laboratorio.rows[0],
      total: filas.length,
      data: filas.map((f) => ({
        id_bitacora: f.id_bitacora,
        fecha: f.fecha_mantenimiento,
        tecnico: f.tecnico,
        equipo: {
          id_equipo: f.id_equipo,
          placa_institucional: f.placa_institucional,
          nombre: f.nombre_equipo,
        },
        tipo_mantenimiento: f.tipo_mantenimiento,
        estado_mantenimiento: f.estado_mantenimiento,
        horas_invertidas: f.horas_invertidas,
      })),
    });
  } catch (error) {
    console.error('Error en mantenimientos por laboratorio:', error.message);

    return res.status(500).json({
      success: false,
      message: 'Error al consultar los mantenimientos del laboratorio',
    });
  }
};

// 3. FALLAS FRECUENTES POR EQUIPO Y LABORATORIO (RF26 / RU10)
// GET /api/reportes/fallas-frecuentes?id_sede=&id_laboratorio=&fecha_desde=&fecha_hasta=

const obtenerFallasFrecuentes = async (req, res) => {
  let filtros;
  try {
    filtros = parsearFiltrosExportacion(req.query);
  } catch (error) {
    return res.status(error.status || 400).json({
      success: false,
      message: error.message,
    });
  }

  try {
    const datos = await consultarFallasFrecuentes(req.usuario, filtros);
    return res.status(200).json({
      success: true,
      data: datos,
    });
  } catch (error) {
    console.error('Error en fallas frecuentes:', error.message);
    return res.status(500).json({
      success: false,
      message: 'Error al calcular las métricas de fallas frecuentes',
    });
  }
};

// 4. EXPORTAR A EXCEL
// GET /api/reportes/exportar-excel?id_sede=&id_laboratorio=&fecha_desde=&fecha_hasta=

const exportarExcel = async (req, res) => {
  let filtros;
  try {
    filtros = parsearFiltrosExportacion(req.query);
  } catch (error) {
    return res.status(error.status || 400).json({
      success: false,
      message: error.message,
    });
  }

  try {
    const [inventario, mantenimientos, incidencias, fallas] = await Promise.all([
      consultarInventario(req.usuario, filtros),
      consultarMantenimientos(req.usuario, filtros),
      consultarIncidencias(req.usuario, filtros),
      consultarFallasFrecuentes(req.usuario, filtros),
    ]);

    const libro = new ExcelJS.Workbook();
    libro.creator = 'Sistema de Inventario ULatina';
    libro.created = new Date();

    const estilarEncabezado = (hoja) => {
      const fila = hoja.getRow(1);
      fila.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      fila.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF1F3864' },
      };
      hoja.views = [{ state: 'frozen', ySplit: 1 }];
      hoja.autoFilter = {
        from: { row: 1, column: 1 },
        to: { row: 1, column: hoja.columns.length },
      };
    };

    // Hoja 1: consolidado del inventario.
    const hojaInv = libro.addWorksheet('Inventario');
    hojaInv.columns = [
      { header: 'Placa', key: 'placa_institucional', width: 22 },
      { header: 'Nombre', key: 'nombre', width: 40 },
      { header: 'Marca', key: 'marca', width: 16 },
      { header: 'Modelo', key: 'modelo', width: 22 },
      { header: 'Año', key: 'anio', width: 8 },
      { header: 'Serie', key: 'numero_serie', width: 20 },
      { header: 'Categoría', key: 'categoria', width: 28 },
      { header: 'Estado', key: 'estado', width: 16 },
      { header: 'Laboratorio', key: 'codigo_laboratorio', width: 18 },
      { header: 'Sede', key: 'sede', width: 14 },
      { header: 'Ubicación', key: 'ubicacion_detalle', width: 36 },
    ];
    hojaInv.addRows(inventario);
    estilarEncabezado(hojaInv);

    // Hoja 2: historial de intervenciones técnicas.
    const hojaMant = libro.addWorksheet('Mantenimientos');
    hojaMant.columns = [
      { header: 'Fecha', key: 'fecha_mantenimiento', width: 20 },
      { header: 'Sede', key: 'sede', width: 16 },
      { header: 'Laboratorio', key: 'codigo_laboratorio', width: 18 },
      { header: 'Placa', key: 'placa_institucional', width: 22 },
      { header: 'Equipo', key: 'nombre_equipo', width: 40 },
      { header: 'Tipo', key: 'tipo_mantenimiento', width: 14 },
      { header: 'Estado', key: 'estado_mantenimiento', width: 20 },
      { header: 'Técnico', key: 'tecnico', width: 28 },
      { header: 'Horas', key: 'horas_invertidas', width: 10 },
      { header: 'Motivo de falla', key: 'motivo_falla', width: 36 },
      { header: 'Trabajo realizado', key: 'descripcion_trabajo', width: 60 },
    ];
    hojaMant.addRows(mantenimientos);
    hojaMant.getColumn('fecha_mantenimiento').numFmt = 'yyyy-mm-dd hh:mm';
    estilarEncabezado(hojaMant);

    // Hoja 3: registro de incidencias técnicas.
    const hojaInc = libro.addWorksheet('Incidencias');
    hojaInc.columns = [
      { header: 'Fecha', key: 'fecha_reporte', width: 20 },
      { header: 'Sede', key: 'sede', width: 16 },
      { header: 'Laboratorio', key: 'codigo_laboratorio', width: 18 },
      { header: 'Placa', key: 'placa_institucional', width: 22 },
      { header: 'Equipo', key: 'nombre_equipo', width: 40 },
      { header: 'Título', key: 'titulo', width: 32 },
      { header: 'Prioridad', key: 'prioridad', width: 14 },
      { header: 'Estado', key: 'estado_incidencia', width: 16 },
      { header: 'Reportado por', key: 'reportado_por', width: 28 },
      { header: 'Descripción de la falla', key: 'descripcion_falla', width: 60 },
    ];
    hojaInc.addRows(incidencias);
    hojaInc.getColumn('fecha_reporte').numFmt = 'yyyy-mm-dd hh:mm';
    estilarEncabezado(hojaInc);

    // Hoja 4: métricas de fallas frecuentes por equipo (RF26 / RU10).
    const hojaFallas = libro.addWorksheet('Fallas frecuentes');
    hojaFallas.columns = [
      { header: 'Sede', key: 'sede', width: 16 },
      { header: 'Laboratorio', key: 'codigo_laboratorio', width: 18 },
      { header: 'Placa', key: 'placa_institucional', width: 22 },
      { header: 'Equipo', key: 'nombre', width: 40 },
      { header: 'Año', key: 'anio', width: 8 },
      { header: 'Estado', key: 'estado', width: 18 },
      { header: 'Correctivos', key: 'correctivos', width: 14 },
      { header: 'Incidencias', key: 'incidencias', width: 14 },
      { header: 'Total fallas', key: 'total_fallas', width: 14 },
      { header: 'Recurrente', key: 'etiqueta_recurrente', width: 14 },
      { header: 'Última falla', key: 'ultima_falla', width: 20 },
    ];
    hojaFallas.addRows(
      fallas.por_equipo.map((f) => ({
        ...f,
        etiqueta_recurrente: f.recurrente ? 'Sí' : 'No',
      }))
    );
    hojaFallas.getColumn('ultima_falla').numFmt = 'yyyy-mm-dd hh:mm';
    estilarEncabezado(hojaFallas);

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="reporte_inventario_ulatina.xlsx"'
    );

    await libro.xlsx.write(res);
    return res.end();
  } catch (error) {
    console.error('Error al exportar Excel:', error.message);

    if (res.headersSent) {
      return res.end();
    }

    return res.status(500).json({
      success: false,
      message: 'Error al generar el archivo Excel',
    });
  }
};

module.exports = {
  obtenerResumenGeneral,
  obtenerMantenimientosPorLaboratorio,
  obtenerFallasFrecuentes,
  exportarExcel,
};
