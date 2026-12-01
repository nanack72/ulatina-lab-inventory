import { solicitarInventario } from './solicitarInventario.js';

const API_URL = '/api/ia';

function cabeceras(token, conCuerpo = false) {
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/json',
    ...(conCuerpo ? { 'Content-Type': 'application/json' } : {}),
  };
}

export async function asistenteDisponible(token, signal) {
  const { respuesta, resultado } = await solicitarInventario(
    `${API_URL}/estado`,
    { headers: cabeceras(token), signal },
    'No fue posible conectar con el servidor.'
  );
  if (!respuesta.ok || resultado?.success !== true) {
    throw new Error(resultado?.message || 'No fue posible consultar el asistente.');
  }
  return resultado.disponible === true;
}

export async function consultarAsistente(pregunta, historial, token, signal) {
  const { respuesta, resultado } = await solicitarInventario(
    `${API_URL}/consultar`,
    {
      method: 'POST',
      headers: cabeceras(token, true),
      body: JSON.stringify({ pregunta, historial }),
      signal,
    },
    'No fue posible conectar con el servidor.'
  );
  if (!respuesta.ok || resultado?.success !== true) {
    throw new Error(resultado?.message || 'El asistente no pudo responder. Intente de nuevo.');
  }
  return { respuesta: resultado.respuesta, herramientas: resultado.herramientas ?? [] };
}
