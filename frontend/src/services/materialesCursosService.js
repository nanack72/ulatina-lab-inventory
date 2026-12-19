const API = '/api/materiales-cursos';

export function consultaMateriales(datos = {}) {
  const parametros = new URLSearchParams();
  Object.entries(datos).forEach(([clave, valor]) => {
    if (valor !== '' && valor !== null && valor !== undefined) parametros.set(clave, String(valor));
  });
  const texto = parametros.toString();
  return texto ? `?${texto}` : '';
}

async function peticion(
  token,
  ruta,
  { method = 'GET', body, archivo, signal, descarga = false } = {}
) {
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: descarga
      ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      : 'application/json',
  };
  let contenido;
  if (archivo) {
    contenido = new FormData();
    contenido.append('archivo', archivo);
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    contenido = JSON.stringify(body);
  }
  let respuesta;
  try {
    respuesta = await fetch(`${API}${ruta}`, {
      method,
      headers,
      body: contenido,
      signal,
      cache: 'no-store',
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error('No fue posible conectar con el servidor.', { cause: error });
  }
  if (descarga && respuesta.ok && respuesta.headers.get('content-type')?.includes('spreadsheetml'))
    return respuesta.blob();
  const resultado = await respuesta.json().catch(() => null);
  if (!respuesta.ok || resultado?.success !== true || descarga) {
    const mensaje =
      respuesta.status === 401
        ? 'Su sesión ya no es válida. Inicie sesión nuevamente.'
        : resultado?.message || 'No fue posible completar la operación de materiales.';
    const error = new Error(mensaje);
    error.status = respuesta.status;
    throw error;
  }
  return resultado.data;
}

export function solicitarMateriales(token, ruta, opciones) {
  return peticion(token, ruta, opciones);
}
export function consultarAccesoMateriales(token, signal) {
  return peticion(token, '/acceso', { signal });
}
export async function descargarMateriales(token, ruta, nombre) {
  const blob = await peticion(token, ruta, { descarga: true });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
