const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const vm = require('node:vm');
const { createRequire } = require('node:module');
const express = require('express');
const { PGlite } = require('@electric-sql/pglite');

const PNG_MINIMO = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex'
);

function cargarEnVm(rutaAbsoluta, overrides = {}) {
  const localReq = createRequire(rutaAbsoluta);
  const mod = { exports: {} };
  vm.runInNewContext(fs.readFileSync(rutaAbsoluta, 'utf8'), {
    module: mod,
    exports: mod.exports,
    console,
    Buffer,
    process,
    setTimeout,
    clearTimeout,
    require: (nombre) => {
      if (Object.hasOwn(overrides, nombre)) {
        return overrides[nombre];
      }
      return localReq(nombre);
    },
  });
  return mod.exports;
}

test('Permisos consistentes: solo Superadministrador es global; Director, Coordinador y Administrador respetan sus laboratorios en todos los módulos (PGlite)', async (t) => {
  const db = new PGlite();
  t.after(() => db.close());

  await db.exec(`
    CREATE TABLE sede(id_sede int PRIMARY KEY, nombre text);
    CREATE TABLE laboratorio(id_laboratorio int PRIMARY KEY, id_sede int, codigo text, nombre text);
    CREATE TABLE categoria(id_categoria int PRIMARY KEY, nombre text);
    CREATE TABLE estado(id_estado serial PRIMARY KEY, nombre text UNIQUE, descripcion text);
    CREATE TABLE usuario(id_usuario int PRIMARY KEY, nombre_completo text, correo_institucional text);
    CREATE TABLE usuario_sede(id_usuario_sede int PRIMARY KEY, id_usuario int, id_sede int);
    CREATE TABLE usuario_laboratorio(id_usuario_sede int, id_sede int, id_laboratorio int);
    CREATE TABLE equipo(
      id_equipo int PRIMARY KEY,
      id_laboratorio int,
      id_categoria int,
      id_estado int,
      nombre text,
      placa_institucional text,
      numero_serie text,
      marca text,
      modelo text,
      anio int,
      caracteristicas text,
      comentarios text,
      ubicacion_detalle text,
      eliminado_en timestamptz
    );
    CREATE TABLE bitacora_mantenimiento(
      id_bitacora serial PRIMARY KEY,
      id_equipo int,
      id_usuario_tecnico int,
      tipo_mantenimiento text,
      motivo_falla text,
      descripcion_trabajo text,
      horas_invertidas numeric,
      fecha_mantenimiento timestamptz DEFAULT CURRENT_TIMESTAMP,
      estado_mantenimiento text
    );
    CREATE TABLE evidencia_fotografica(
      id_evidencia serial PRIMARY KEY,
      id_bitacora int,
      tipo_evidencia text,
      url_foto text,
      descripcion text,
      mime text,
      datos bytea,
      fecha_subida timestamptz DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE incidencia_reporte(
      id_incidencia serial PRIMARY KEY,
      id_equipo int,
      id_usuario_reporta int,
      titulo text,
      descripcion_falla text,
      prioridad text,
      estado_incidencia text,
      fecha_reporte timestamptz DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE historial_estado(
      id_historial_estado serial PRIMARY KEY,
      id_equipo int,
      motivo text
    );

    INSERT INTO sede VALUES (1, 'Heredia');
    INSERT INTO laboratorio VALUES (1, 1, 'LAB-01', 'Laboratorio 1'), (2, 1, 'LAB-02', 'Laboratorio 2');
    INSERT INTO categoria VALUES (1, 'Instrumentación');
    INSERT INTO estado (id_estado, nombre, descripcion) VALUES
      (1, 'Operativo', 'Equipo operativo'),
      (2, 'En mantenimiento', 'Equipo en mantenimiento');
    INSERT INTO usuario VALUES
      (1, 'Super Admin', 'super@ulatina.cr'),
      (2, 'Director Sin Labs', 'director@ulatina.cr'),
      (3, 'Coordinador Lab 1', 'coord@ulatina.cr'),
      (4, 'Admin Sin Labs', 'admin@ulatina.cr');
    INSERT INTO usuario_sede VALUES (10, 3, 1);
    INSERT INTO usuario_laboratorio VALUES (10, 1, 1);

    INSERT INTO equipo (id_equipo, id_laboratorio, id_categoria, id_estado, nombre, placa_institucional, numero_serie, marca, modelo, eliminado_en) VALUES
      (10, 1, 1, 1, 'Osciloscopio Lab 1', 'PLA-010', 'SER-010', 'Tektronix', 'TBS', NULL),
      (20, 2, 1, 1, 'Multímetro Lab 2', 'PLA-020', 'SER-020', 'Fluke', '87V', NULL);

    INSERT INTO bitacora_mantenimiento (id_bitacora, id_equipo, id_usuario_tecnico, tipo_mantenimiento, descripcion_trabajo, horas_invertidas, estado_mantenimiento) VALUES
      (100, 10, 1, 'Preventivo', 'Limpieza Lab 1', 1, 'En Proceso'),
      (200, 20, 1, 'Preventivo', 'Limpieza Lab 2', 1, 'En Proceso');
    SELECT setval(pg_get_serial_sequence('bitacora_mantenimiento', 'id_bitacora'), 300);

    INSERT INTO incidencia_reporte (id_incidencia, id_equipo, id_usuario_reporta, titulo, descripcion_falla, prioridad, estado_incidencia) VALUES
      (500, 10, 1, 'Falla Lab 1', 'No enciende', 'Alta', 'Abierta'),
      (600, 20, 1, 'Falla Lab 2', 'Pantalla borrosa', 'Media', 'Abierta');
    SELECT setval(pg_get_serial_sequence('incidencia_reporte', 'id_incidencia'), 700);
  `);

  await db.query(
    `INSERT INTO evidencia_fotografica (id_evidencia, id_bitacora, tipo_evidencia, url_foto, descripcion, mime, datos)
     VALUES (1000, 100, 'Antes', 'db://evidencias/1000.png', 'Foto Lab 1', 'image/png', $1),
            (2000, 200, 'Antes', 'db://evidencias/2000.png', 'Foto Lab 2', 'image/png', $1)`,
    [PNG_MINIMO]
  );
  await db.exec(
    `SELECT setval(pg_get_serial_sequence('evidencia_fotografica', 'id_evidencia'), 3000)`
  );

  const pool = {
    query: (sql, args) => db.query(sql, args),
    connect: async () => ({
      query: (sql, args) => {
        if (/set_config/i.test(sql)) return Promise.resolve({ rows: [], rowCount: 0 });
        return db.query(sql.replace(/FOR (?:UPDATE|SHARE) OF [a-z, ]+/gi, ''), args);
      },
      release() {},
    }),
  };

  const accesoEquipos = cargarEnVm(path.join(__dirname, '../src/utils/accesoEquipos.js'), {
    '../config/database': pool,
  });
  const permisosMiddleware = cargarEnVm(
    path.join(__dirname, '../src/middlewares/permisosMiddleware.js'),
    { '../config/database': pool }
  );
  const mantCtrl = cargarEnVm(
    path.join(__dirname, '../src/controllers/mantenimientosController.js'),
    {
      '../config/database': pool,
      '../utils/accesoEquipos': accesoEquipos,
    }
  );
  const incCtrl = cargarEnVm(path.join(__dirname, '../src/controllers/incidenciasController.js'), {
    '../config/database': pool,
    '../utils/accesoEquipos': accesoEquipos,
  });
  const evCtrl = cargarEnVm(path.join(__dirname, '../src/controllers/evidenciasController.js'), {
    '../config/database': pool,
    '../utils/accesoEquipos': accesoEquipos,
  });
  const repCtrl = cargarEnVm(path.join(__dirname, '../src/controllers/reportesController.js'), {
    '../config/database': pool,
  });

  // Montar reportesRoutes reales con un verificador de token configurable por cabecera de prueba.
  const reportesRouter = cargarEnVm(path.join(__dirname, '../src/routes/reportesRoutes.js'), {
    '../controllers/reportesController': repCtrl,
    '../middlewares/permisosMiddleware': permisosMiddleware,
    '../middlewares/authMiddleware': {
      verificarToken: (req, _res, next) => {
        req.usuario = {
          idUsuario: Number(req.headers['x-test-user']),
          rol: String(req.headers['x-test-rol']),
        };
        next();
      },
    },
  });

  const app = express();
  app.use('/api/reportes', reportesRouter);
  const servidor = http.createServer(app);
  await new Promise((resolve) => servidor.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => servidor.close(resolve)));
  const baseReportes = `http://127.0.0.1:${servidor.address().port}/api/reportes`;

  const invocar = async (fn, req, usuario) => {
    const res = {
      codigo: 200,
      headers: {},
      status(c) {
        this.codigo = c;
        return this;
      },
      json(d) {
        this.body = d;
        return this;
      },
      set(h) {
        Object.assign(this.headers, h);
        return this;
      },
      send(d) {
        this.raw = d;
        return this;
      },
    };
    await fn({ query: {}, params: {}, body: {}, ...req, usuario }, res);
    return res;
  };

  const superAdmin = { idUsuario: 1, rol: 'Superadministrador' };
  const directorSinLabs = { idUsuario: 2, rol: 'Director' };
  const coordLab1 = { idUsuario: 3, rol: 'Coordinador' };
  const adminSinLabs = { idUsuario: 4, rol: 'Administrador' };

  // 1. Director y Administrador SIN laboratorios asignados deben ser bloqueados en TODOS los módulos.
  for (const usuarioSinLabs of [directorSinLabs, adminSinLabs]) {
    const crearMant = await invocar(
      mantCtrl.crearMantenimiento,
      {
        body: {
          id_equipo: 10,
          tipo_mantenimiento: 'Preventivo',
          descripcion_trabajo: 'No autorizado',
          horas_invertidas: 1,
        },
      },
      usuarioSinLabs
    );
    assert.equal(crearMant.codigo, 403);

    assert.equal(
      (await invocar(mantCtrl.obtenerMantenimientoPorId, { params: { id: '100' } }, usuarioSinLabs))
        .codigo,
      403
    );
    assert.equal(
      (
        await invocar(
          mantCtrl.obtenerHistorialPorEquipo,
          { params: { idEquipo: '10' } },
          usuarioSinLabs
        )
      ).codigo,
      403
    );
    assert.equal(
      (
        await invocar(
          mantCtrl.actualizarEstadoMantenimiento,
          { params: { id: '100' }, body: { horas_invertidas: 2 } },
          usuarioSinLabs
        )
      ).codigo,
      403
    );

    const listaMant = await invocar(mantCtrl.obtenerMantenimientos, { query: {} }, usuarioSinLabs);
    assert.equal(listaMant.codigo, 200);
    assert.equal(listaMant.body.total, 0);

    const crearInc = await invocar(
      incCtrl.crearIncidencia,
      {
        body: {
          id_equipo: 10,
          titulo: 'Falla sin permiso',
          descripcion_falla: 'Detalle',
          prioridad: 'Media',
        },
      },
      usuarioSinLabs
    );
    assert.equal(crearInc.codigo, 403);
    assert.equal(
      (await invocar(incCtrl.obtenerIncidencias, { query: {} }, usuarioSinLabs)).body.total,
      0
    );
    assert.equal(
      (
        await invocar(
          incCtrl.actualizarEstadoIncidencia,
          { params: { id: '500' }, body: { nuevo_estado: 'En Revisión' } },
          usuarioSinLabs
        )
      ).codigo,
      403
    );

    assert.equal(
      (
        await invocar(
          evCtrl.subirEvidencia,
          {
            file: { buffer: PNG_MINIMO, originalname: 'a.png' },
            body: { id_bitacora: '100', tipo_evidencia: 'Antes' },
          },
          usuarioSinLabs
        )
      ).codigo,
      403
    );
    assert.equal(
      (
        await invocar(
          evCtrl.obtenerEvidenciasPorBitacora,
          { params: { id_bitacora: '100' } },
          usuarioSinLabs
        )
      ).codigo,
      403
    );
    assert.equal(
      (await invocar(evCtrl.obtenerArchivoEvidencia, { params: { id: '1000' } }, usuarioSinLabs))
        .codigo,
      403
    );

    const resumen = await invocar(repCtrl.obtenerResumenGeneral, {}, usuarioSinLabs);
    assert.equal(resumen.codigo, 200);
    assert.equal(resumen.body.data.total_equipos, 0);
    assert.equal(resumen.body.data.mantenimientos.total, 0);
    assert.equal(resumen.body.data.equipos_por_laboratorio.length, 0);

    const respRutaLab = await fetch(`${baseReportes}/mantenimientos-laboratorio/1`, {
      headers: {
        'x-test-user': String(usuarioSinLabs.idUsuario),
        'x-test-rol': usuarioSinLabs.rol,
      },
    });
    assert.equal(respRutaLab.status, 403);
  }

  // 2. Coordinador asignado SOLO a Lab 1 opera en Lab 1 y queda bloqueado en Lab 2.
  const listaCoord = await invocar(mantCtrl.obtenerMantenimientos, { query: {} }, coordLab1);
  assert.equal(listaCoord.body.total, 1);
  assert.equal(listaCoord.body.data[0].id_laboratorio, 1);

  assert.equal(
    (await invocar(mantCtrl.obtenerMantenimientoPorId, { params: { id: '100' } }, coordLab1))
      .codigo,
    200
  );
  assert.equal(
    (await invocar(mantCtrl.obtenerMantenimientoPorId, { params: { id: '200' } }, coordLab1))
      .codigo,
    403
  );

  const incCoord = await invocar(incCtrl.obtenerIncidencias, { query: {} }, coordLab1);
  assert.equal(incCoord.body.total, 1);
  assert.equal(incCoord.body.data[0].id_equipo, 10);

  assert.equal(
    (await invocar(evCtrl.obtenerArchivoEvidencia, { params: { id: '1000' } }, coordLab1)).codigo,
    200
  );
  assert.equal(
    (await invocar(evCtrl.obtenerArchivoEvidencia, { params: { id: '2000' } }, coordLab1)).codigo,
    403
  );

  const resumenCoord = await invocar(repCtrl.obtenerResumenGeneral, {}, coordLab1);
  assert.equal(resumenCoord.body.data.total_equipos, 1);
  assert.equal(resumenCoord.body.data.equipos_por_laboratorio.length, 1);
  assert.equal(resumenCoord.body.data.equipos_por_laboratorio[0].id_laboratorio, 1);

  const respCoordLab1 = await fetch(`${baseReportes}/mantenimientos-laboratorio/1`, {
    headers: { 'x-test-user': '3', 'x-test-rol': 'Coordinador' },
  });
  assert.equal(respCoordLab1.status, 200);
  const respCoordLab2 = await fetch(`${baseReportes}/mantenimientos-laboratorio/2`, {
    headers: { 'x-test-user': '3', 'x-test-rol': 'Coordinador' },
  });
  assert.equal(respCoordLab2.status, 403);

  // 3. Superadministrador conserva acceso global sin asignaciones manuales.
  assert.equal(
    (await invocar(mantCtrl.obtenerMantenimientos, { query: {} }, superAdmin)).body.total,
    2
  );
  assert.equal(
    (await invocar(incCtrl.obtenerIncidencias, { query: {} }, superAdmin)).body.total,
    2
  );
  assert.equal(
    (await invocar(evCtrl.obtenerArchivoEvidencia, { params: { id: '2000' } }, superAdmin)).codigo,
    200
  );
  assert.equal(
    (await invocar(repCtrl.obtenerResumenGeneral, {}, superAdmin)).body.data.total_equipos,
    2
  );
  const respSuperLab2 = await fetch(`${baseReportes}/mantenimientos-laboratorio/2`, {
    headers: { 'x-test-user': '1', 'x-test-rol': 'Superadministrador' },
  });
  assert.equal(respSuperLab2.status, 200);
});

test('Endurecimiento de seguridad: catálogos exigen JWT, login limita longitud y errores no filtran migraciones', async (t) => {
  // 1. sedesRoutes, categoriasRoutes y estadosRoutes exigen verificarToken.
  const authMock = {
    verificarToken: (req, res, next) => {
      if (req.headers.authorization !== 'Bearer token-valido') {
        return res.status(401).json({ success: false, message: 'Debe iniciar sesión.' });
      }
      req.usuario = { idUsuario: 1, rol: 'Superadministrador' };
      return next();
    },
  };

  const sedesRouter = cargarEnVm(path.join(__dirname, '../src/routes/sedesRoutes.js'), {
    '../middlewares/authMiddleware': authMock,
    '../controllers/sedesController': {
      obtenerSedes: (_req, res) => res.json({ success: true, data: [{ id_sede: 1 }] }),
    },
  });
  const categoriasRouter = cargarEnVm(path.join(__dirname, '../src/routes/categoriasRoutes.js'), {
    '../middlewares/authMiddleware': authMock,
    '../controllers/categoriasController': {
      obtenerCategorias: (_req, res) => res.json({ success: true, data: [{ id_categoria: 1 }] }),
    },
  });
  const estadosRouter = cargarEnVm(path.join(__dirname, '../src/routes/estadosRoutes.js'), {
    '../middlewares/authMiddleware': authMock,
    '../controllers/estadosController': {
      obtenerEstados: (_req, res) => res.json({ success: true, data: [{ id_estado: 1 }] }),
    },
  });

  const app = express();
  app.use('/api/sedes', sedesRouter);
  app.use('/api/categorias', categoriasRouter);
  app.use('/api/estados', estadosRouter);
  const srv = http.createServer(app);
  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => srv.close(resolve)));
  const base = `http://127.0.0.1:${srv.address().port}`;

  for (const ruta of ['/api/sedes', '/api/categorias', '/api/estados']) {
    const sinToken = await fetch(`${base}${ruta}`);
    assert.equal(sinToken.status, 401, `${ruta} debe rechazar sin JWT`);
    const conToken = await fetch(`${base}${ruta}`, {
      headers: { Authorization: 'Bearer token-valido' },
    });
    assert.equal(conToken.status, 200, `${ruta} debe responder 200 con JWT válido`);
  }

  // 2. Login rechaza contraseñas > 72 bytes o correos > 254 chars con 401 genérico sin consultar BD.
  let consultasBd = 0;
  const authCtrl = cargarEnVm(path.join(__dirname, '../src/controllers/authController.js'), {
    '../config/database': {
      query: async () => {
        consultasBd += 1;
        return { rows: [], rowCount: 0 };
      },
    },
  });

  for (const payload of [
    { correo: 'admin@ulatina.net', contrasena: 'a'.repeat(73) },
    { correo: `${'u'.repeat(250)}@ulatina.net`, contrasena: 'ClaveSegura2026!' },
  ]) {
    let statusCode = 200;
    let body = null;
    await authCtrl.login(
      { body: payload },
      {
        status(c) {
          statusCode = c;
          return this;
        },
        json(d) {
          body = d;
          return this;
        },
      }
    );
    assert.equal(statusCode, 401);
    assert.equal(body?.message, 'Credenciales inválidas');
  }
  assert.equal(consultasBd, 0, 'Payloads fuera de longitud no deben consultar la base de datos');

  // 3. evidenciasController no expone nombres de archivos de migración ante 42703/42501.
  const evCtrlError = cargarEnVm(path.join(__dirname, '../src/controllers/evidenciasController.js'), {
    '../utils/accesoEquipos': {
      verificarAccesoEquipo: async () => false,
    },
    '../config/database': {
      query: async () => {
        const err = new Error('column datos does not exist');
        err.code = '42703';
        throw err;
      },
    },
  });
  let evStatus = 200;
  let evBody = null;
  await evCtrlError.obtenerArchivoEvidencia(
    { params: { id: '1' }, usuario: { idUsuario: 1, rol: 'Superadministrador' } },
    {
      status(c) {
        evStatus = c;
        return this;
      },
      json(d) {
        evBody = d;
        return this;
      },
    }
  );
  assert.equal(evStatus, 503);
  assert.equal(/migraci[oó]n|010_|\.sql/i.test(evBody?.message || ''), false);
});

test('Roles en incidencias: Profesor reporta en su laboratorio sin cambiar estado; Consulta TI queda en solo lectura (PGlite)', async (t) => {
  const db = new PGlite();
  t.after(() => db.close());

  await db.exec(`
    CREATE TABLE sede(id_sede int PRIMARY KEY, nombre text);
    CREATE TABLE laboratorio(id_laboratorio int PRIMARY KEY, id_sede int, codigo text, nombre text);
    CREATE TABLE estado(id_estado int PRIMARY KEY, nombre text);
    CREATE TABLE usuario(id_usuario int PRIMARY KEY, nombre_completo text);
    CREATE TABLE usuario_sede(id_usuario_sede int PRIMARY KEY, id_usuario int, id_sede int);
    CREATE TABLE usuario_laboratorio(id_usuario_sede int, id_sede int, id_laboratorio int);
    CREATE TABLE equipo(
      id_equipo int PRIMARY KEY,
      id_laboratorio int,
      id_estado int,
      nombre text,
      placa_institucional text,
      eliminado_en timestamptz
    );
    CREATE TABLE incidencia_reporte(
      id_incidencia serial PRIMARY KEY,
      id_equipo int,
      id_usuario_reporta int,
      titulo text,
      descripcion_falla text,
      prioridad text,
      estado_incidencia text,
      fecha_reporte timestamptz DEFAULT CURRENT_TIMESTAMP
    );

    INSERT INTO sede VALUES (1, 'Heredia');
    INSERT INTO laboratorio VALUES (1, 1, 'LAB-01', 'Lab 1'), (2, 1, 'LAB-02', 'Lab 2');
    INSERT INTO estado VALUES (1, 'Operativo');
    INSERT INTO usuario VALUES (10, 'Profesor Lab 1'), (11, 'Consulta TI');
    INSERT INTO usuario_sede VALUES (1, 10, 1), (2, 11, 1);
    INSERT INTO usuario_laboratorio VALUES (1, 1, 1), (2, 1, 1);
    INSERT INTO equipo VALUES (100, 1, 1, 'Proyector Aula 1', 'PL-100', NULL), (200, 2, 1, 'PC Lab 2', 'PL-200', NULL);
  `);

  const pool = {
    query: (sql, args) => db.query(sql, args),
    connect: async () => ({
      query: (sql, args) => db.query(sql.replace(/FOR (?:UPDATE|SHARE) OF [a-z, ]+/gi, ''), args),
      release() {},
    }),
  };

  const accesoEquipos = cargarEnVm(path.join(__dirname, '../src/utils/accesoEquipos.js'), {
    '../config/database': pool,
  });
  const permisosMiddleware = cargarEnVm(
    path.join(__dirname, '../src/middlewares/permisosMiddleware.js'),
    { '../config/database': pool }
  );
  const incCtrl = cargarEnVm(path.join(__dirname, '../src/controllers/incidenciasController.js'), {
    '../config/database': pool,
    '../utils/accesoEquipos': accesoEquipos,
  });
  const incidenciasRouter = cargarEnVm(
    path.join(__dirname, '../src/routes/incidenciasRoutes.js'),
    {
      '../controllers/incidenciasController': incCtrl,
      '../middlewares/permisosMiddleware': permisosMiddleware,
      '../middlewares/authMiddleware': {
        verificarToken: (req, _res, next) => {
          req.usuario = {
            idUsuario: Number(req.headers['x-test-user']),
            rol: String(req.headers['x-test-rol']),
          };
          next();
        },
      },
    }
  );

  const app = express();
  app.use(express.json());
  app.use('/api/incidencias', incidenciasRouter);
  const srv = http.createServer(app);
  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => srv.close(resolve)));
  const base = `http://127.0.0.1:${srv.address().port}/api/incidencias`;

  // 1. Profesor reporta incidencia en su laboratorio asignado -> 201.
  const profOk = await fetch(base, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-test-user': '10',
      'x-test-rol': 'Profesor',
    },
    body: JSON.stringify({
      id_equipo: 100,
      titulo: 'Proyector sin señal HDMI',
      descripcion_falla: 'El proyector no detecta señal en clase.',
      prioridad: 'Alta',
    }),
  });
  assert.equal(profOk.status, 201);
  const creada = await profOk.json();
  assert.equal(creada.data.estado_incidencia, 'Abierta');

  // 2. Profesor NO puede reportar en laboratorio no asignado -> 403.
  const profLabAjeno = await fetch(base, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-test-user': '10',
      'x-test-rol': 'Profesor',
    },
    body: JSON.stringify({
      id_equipo: 200,
      titulo: 'Falla en lab ajeno',
      descripcion_falla: 'No asignado',
      prioridad: 'Media',
    }),
  });
  assert.equal(profLabAjeno.status, 403);

  // 3. Profesor NO puede cambiar estado de incidencias -> 403.
  const profPatch = await fetch(`${base}/${creada.data.id_incidencia}/estado`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      'x-test-user': '10',
      'x-test-rol': 'Profesor',
    },
    body: JSON.stringify({ nuevo_estado: 'Resuelta' }),
  });
  assert.equal(profPatch.status, 403);

  // 4. Consulta TI puede listar su laboratorio (200), pero NO reportar ni cambiar estado (403).
  const tiGet = await fetch(base, {
    headers: { 'x-test-user': '11', 'x-test-rol': 'Consulta TI' },
  });
  assert.equal(tiGet.status, 200);
  const tiPost = await fetch(base, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-test-user': '11',
      'x-test-rol': 'Consulta TI',
    },
    body: JSON.stringify({
      id_equipo: 100,
      titulo: 'Intento consulta',
      descripcion_falla: 'Solo lectura',
      prioridad: 'Baja',
    }),
  });
  assert.equal(tiPost.status, 403);
});
