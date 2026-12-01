import test from 'node:test';
import assert from 'node:assert/strict';

import { fuentesConsultadas, historialParaEnviar } from '../src/utils/asistente.js';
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
