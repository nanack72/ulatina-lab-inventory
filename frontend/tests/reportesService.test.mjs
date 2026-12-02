import test from 'node:test';
import assert from 'node:assert/strict';

import { consultarFallasFrecuentes } from '../src/services/reportesService.js';

test('consultarFallasFrecuentes envía filtros opcionales, cabecera Bearer y devuelve data', async (t) => {
  const fetchOriginal = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = fetchOriginal;
  });

  let solicitud = null;
  globalThis.fetch = async (url, opciones) => {
    solicitud = { url, opciones };
    return {
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        data: {
          umbral_recurrente: 2,
          resumen: { total_fallas: 3 },
          por_equipo: [{ id_equipo: 1, total_fallas: 3 }],
          por_laboratorio: [{ id_laboratorio: 1, total_fallas: 3 }],
        },
      }),
    };
  };

  const data = await consultarFallasFrecuentes('jwt-prueba', {
    id_sede: '1',
    id_laboratorio: '2',
    fecha_desde: '2026-11-01',
    fecha_hasta: '2026-11-30',
  });

  assert.equal(
    solicitud.url,
    '/api/reportes/fallas-frecuentes?id_sede=1&id_laboratorio=2&fecha_desde=2026-11-01&fecha_hasta=2026-11-30'
  );
  assert.equal(solicitud.opciones.headers.Authorization, 'Bearer jwt-prueba');
  assert.equal(data.resumen.total_fallas, 3);
});

test('consultarFallasFrecuentes propaga el mensaje y estado HTTP en caso de error', async (t) => {
  const fetchOriginal = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = fetchOriginal;
  });

  globalThis.fetch = async () => ({
    ok: false,
    status: 400,
    json: async () => ({
      success: false,
      message: 'La fecha inicial no puede ser posterior a la final.',
    }),
  });

  await assert.rejects(
    () => consultarFallasFrecuentes('jwt-prueba', { fecha_desde: '2026-11-28', fecha_hasta: '2026-11-01' }),
    (err) => err.status === 400 && /fecha inicial/i.test(err.message)
  );
});
