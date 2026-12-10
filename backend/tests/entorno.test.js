const assert = require('node:assert/strict');
const { test } = require('node:test');
const { problemasDeEntorno } = require('../src/config/validarEntorno');

const base = { DATABASE_URL: 'postgresql://x', JWT_SECRET: 'a'.repeat(48) };

test('una configuración completa no genera problemas', () => {
  assert.deepEqual(problemasDeEntorno(base), []);
});

test('se rechaza un JWT_SECRET ausente, de ejemplo o corto', () => {
  assert.equal(problemasDeEntorno({ ...base, JWT_SECRET: '' }).length, 1);
  assert.match(
    problemasDeEntorno({ ...base, JWT_SECRET: 'tu_secreto_super_seguro_para_jwt' })[0],
    /ejemplo/
  );
  assert.match(problemasDeEntorno({ ...base, JWT_SECRET: 'corto' })[0], /32 caracteres/);
});

test('se exige DATABASE_URL', () => {
  assert.match(problemasDeEntorno({ ...base, DATABASE_URL: '' })[0], /DATABASE_URL/);
});

test('los catálogos exigen sesión', async (t) => {
  process.env.DATABASE_URL = process.env.DATABASE_URL || base.DATABASE_URL;
  process.env.JWT_SECRET = process.env.JWT_SECRET || base.JWT_SECRET;
  const http = require('node:http');
  const express = require('express');
  const app = express();
  app.use('/api/sedes', require('../src/routes/sedesRoutes'));
  app.use('/api/categorias', require('../src/routes/categoriasRoutes'));
  app.use('/api/estados', require('../src/routes/estadosRoutes'));
  const servidor = http.createServer(app);
  await new Promise((resolve) => servidor.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => servidor.close(resolve)));
  const url = `http://127.0.0.1:${servidor.address().port}/api`;

  for (const ruta of ['sedes', 'categorias', 'estados']) {
    const respuesta = await fetch(`${url}/${ruta}`);
    assert.equal(respuesta.status, 401, `/api/${ruta} debe pedir sesión`);
  }
});

test('rutas inexistentes y errores internos responden JSON sin detalles', async (t) => {
  const http = require('node:http');
  const express = require('express');
  const { rutaNoEncontrada, manejadorErrores } = require('../src/middlewares/erroresApi');
  const app = express();
  app.get('/api/falla', () => {
    throw new Error('detalle secreto de la base');
  });
  app.use('/api', rutaNoEncontrada);
  app.use(manejadorErrores);
  const silencio = console.error;
  console.error = () => {};
  t.after(() => {
    console.error = silencio;
  });
  const servidor = http.createServer(app);
  await new Promise((resolve) => servidor.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => servidor.close(resolve)));
  const url = `http://127.0.0.1:${servidor.address().port}/api`;

  const noExiste = await fetch(`${url}/no-existe`);
  assert.equal(noExiste.status, 404);
  assert.equal((await noExiste.json()).success, false);

  const falla = await fetch(`${url}/falla`);
  assert.equal(falla.status, 500);
  const cuerpo = await falla.json();
  assert.equal(cuerpo.success, false);
  assert.ok(!JSON.stringify(cuerpo).includes('secreto'));
});


test('las rutas del asistente rechazan solicitudes sin autenticación', async (t) => {
  process.env.DATABASE_URL = process.env.DATABASE_URL || base.DATABASE_URL;
  process.env.JWT_SECRET = process.env.JWT_SECRET || base.JWT_SECRET;
  const http = require('node:http');
  const express = require('express');
  const app = express();
  app.use(express.json());
  app.use('/api/ia', require('../src/routes/iaRoutes'));
  const servidor = http.createServer(app);
  await new Promise((resolve) => servidor.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => servidor.close(resolve)));
  const url = `http://127.0.0.1:${servidor.address().port}/api/ia`;
  const estado = await fetch(`${url}/estado`);
  assert.equal(estado.status, 401);
  const consulta = await fetch(`${url}/consultar`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pregunta: '¿Cuántos equipos hay?' }),
  });
  assert.equal(consulta.status, 401);
});
