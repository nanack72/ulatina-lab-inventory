export const ESTADOS = {
  borrador: 'Borrador',
  enviada: 'Enviada',
  en_revision: 'En revisión',
  devuelta: 'Devuelta',
  aprobada: 'Aprobada',
  remitida: 'Remitida a Compras',
  cancelada: 'Cancelada',
};
export const CAMPOS_PARTIDA = [
  ['curso', 'Materia o curso'],
  ['objetivo', 'Descripción y objetivo'],
  ['nombre_material', 'Material'],
  ['unidad_medida', 'Unidad de medida'],
  ['cantidad', 'Cantidad'],
  ['precio_unitario', 'Precio unitario'],
  ['proveedor', 'Posible proveedor'],
  ['fecha_estimada', 'Fecha estimada'],
  ['enlace', 'Enlace'],
  ['observaciones', 'Observaciones'],
];
export const periodoTexto = (p) =>
  `${['', 'I', 'II', 'III'][p.cuatrimestre]} Cuatrimestre ${p.anio}`;

function enteroEscalado(valor, escala) {
  const t = String(valor ?? '').trim();
  if (!new RegExp(`^\\d{1,10}(?:\\.\\d{1,${escala}})?$`).test(t)) return 0n;
  const [entero, fraccion = ''] = t.split('.');
  return BigInt(entero) * 10n ** BigInt(escala) + BigInt(fraccion.padEnd(escala, '0'));
}
export function centavosPartida(m) {
  return (enteroEscalado(m.cantidad, 3) * enteroEscalado(m.precio_unitario, 2) + 500n) / 1000n;
}
export function centavosMonto(monto) {
  const t = String(monto ?? '0');
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return 0n;
  const [entero, fraccion = ''] = t.split('.');
  return BigInt(entero) * 100n + BigInt(fraccion.padEnd(2, '0'));
}
export function dinero(monto, moneda = 'CRC') {
  const c = typeof monto === 'bigint' ? monto : centavosMonto(monto);
  const parte = new Intl.NumberFormat('es-CR', { maximumFractionDigits: 0 }).format(c / 100n);
  return `${moneda === 'USD' ? 'US$' : '₡'}${parte},${String(c % 100n).padStart(2, '0')}`;
}
export function fechaHora(valor) {
  return valor
    ? new Intl.DateTimeFormat('es-CR', {
        dateStyle: 'short',
        timeStyle: 'short',
        timeZone: 'America/Costa_Rica',
      }).format(new Date(valor))
    : '—';
}
export function accionesEstado(s) {
  const acciones = [];
  if (s.puede_editar && ['borrador', 'devuelta'].includes(s.estado)) {
    if (s.abierto) acciones.push(['enviada', 'Enviar a revisión']);
    acciones.push(['cancelada', 'Cancelar solicitud']);
  }
  if (s.puede_revisar) {
    if (s.estado === 'enviada') acciones.push(['en_revision', 'Iniciar revisión']);
    if (['enviada', 'en_revision'].includes(s.estado))
      acciones.push(['devuelta', 'Devolver para corrección'], ['aprobada', 'Aprobar']);
    if (s.estado === 'aprobada') acciones.push(['remitida', 'Marcar remitida a Compras']);
  }
  return acciones;
}
export function nuevaPartida(id, datos = {}) {
  const partida = {
    clave: id,
    imagen_base64: datos.imagen_base64 || '',
    mime_vista: 'image/jpeg',
    fila: datos.fila,
    errores: datos.errores || [],
  };
  for (const [campo] of CAMPOS_PARTIDA)
    partida[campo] =
      datos[campo] == null ? (campo === 'cantidad' ? '1' : '') : String(datos[campo]);
  return partida;
}
export function serializarPartidas(partidas) {
  return partidas.map((p) =>
    Object.fromEntries([
      ...CAMPOS_PARTIDA.map(([campo]) => [campo, p[campo]]),
      ['imagen_base64', p.imagen_base64 || null],
    ])
  );
}
