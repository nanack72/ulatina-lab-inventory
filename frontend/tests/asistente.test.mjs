import test from 'node:test';
import assert from 'node:assert/strict';

import { ajustarAlturaPregunta, fuentesConsultadas, historialParaEnviar } from '../src/utils/asistente.js';
import { asistenteDisponible, consultarAsistente } from '../src/services/iaService.js';

test('fuentesConsultadas traduce las herramientas sin repetir y descarta las desconocidas', () => {
  assert.deepEqual(
    fuentesConsultadas(['buscar_equipos', 'buscar_equipos', 'listar_mantenimientos', 'otra']),
    ['Inventario de equipos', 'Bitácora de mantenimiento']
  );
  assert.deepEqual(fuentesConsultadas(), []);
});

test('historialParaEnviar omite errores y datos extra de cada turno', () => {
  assert.deepEqual(
    historialParaEnviar([
      { role: 'user', content: 'hola' },
      { role: 'assistant', content: 'buenas', herramientas: ['buscar_equipos'] },
      { role: 'assistant', content: 'falló', error: true },
    ]),
    [
      { role: 'user', content: 'hola' },
      { role: 'assistant', content: 'buenas' },
    ]
  );
});

test('consultarAsistente envía token, pregunta e historial y devuelve la respuesta', async () => {
  const original = globalThis.fetch;
  let pedido;
  globalThis.fetch = async (url, opciones) => {
    pedido = { url, opciones };
    return {
      ok: true,
      status: 200,
      json: async () => ({ success: true, respuesta: 'Hay 3.', herramientas: ['buscar_equipos'] }),
    };
  };
  try {
    const r = await consultarAsistente('¿Cuántos?', [{ role: 'user', content: 'a' }], 'tok');
    assert.equal(pedido.url, '/api/ia/consultar');
    assert.equal(pedido.opciones.method, 'POST');
    assert.equal(pedido.opciones.headers.Authorization, 'Bearer tok');
    assert.deepEqual(JSON.parse(pedido.opciones.body), {
      pregunta: '¿Cuántos?',
      historial: [{ role: 'user', content: 'a' }],
    });
    assert.deepEqual(r, { respuesta: 'Hay 3.', herramientas: ['buscar_equipos'] });
  } finally {
    globalThis.fetch = original;
  }
});

test('el servicio muestra el mensaje del servidor cuando falla', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: false,
    status: 503,
    json: async () => ({ success: false, message: 'El asistente aún no está configurado.' }),
  });
  try {
    await assert.rejects(() => consultarAsistente('x', [], 't'), /aún no está configurado/);
    await assert.rejects(() => asistenteDisponible('t'), /aún no está configurado/);
  } finally {
    globalThis.fetch = original;
  }
});


test('el campo crece hasta cinco líneas, luego desplaza y vuelve a encogerse', () => {
  const campo = { style: {}, scrollHeight: 42 };
  const estilo = () => ({
    lineHeight: '19.6px', minHeight: '44px', paddingTop: '11px',
    paddingBottom: '11px', borderTopWidth: '1px', borderBottomWidth: '1px',
  });
  ajustarAlturaPregunta(campo, estilo);
  assert.equal(campo.style.height, '44px');
  assert.equal(campo.style.overflowY, 'hidden');
  campo.scrollHeight = 81;
  ajustarAlturaPregunta(campo, estilo);
  assert.equal(campo.style.height, '83px');
  assert.equal(campo.style.overflowY, 'hidden');
  campo.scrollHeight = 120;
  ajustarAlturaPregunta(campo, estilo);
  assert.equal(campo.style.height, '122px');
  assert.equal(campo.style.overflowY, 'hidden');
  campo.scrollHeight = 140;
  ajustarAlturaPregunta(campo, estilo);
  assert.equal(campo.style.height, '122px');
  assert.equal(campo.style.overflowY, 'auto');
  campo.scrollHeight = 42;
  ajustarAlturaPregunta(campo, estilo);
  assert.equal(campo.style.height, '44px');
  assert.equal(campo.style.overflowY, 'hidden');
});

test('el asistente no depende de clases definidas en otras hojas de estilo para ocultar textos', async () => {
  const { readFileSync } = await import('node:fs');
  const leer = (ruta) => readFileSync(new URL(ruta, import.meta.url), 'utf8');
  const css = leer('../src/styles/asistente.css');
  assert.match(css, /\.asi-sr-only\s*\{/);
  for (const archivo of ['ChatAsistente', 'MensajeAsistente']) {
    const codigo = leer(`../src/components/asistente/${archivo}.jsx`);
    assert.ok(!codigo.includes('inv-sr-only'), `${archivo} usa una clase de inventario.css`);
  }
});
