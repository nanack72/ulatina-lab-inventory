import { ChevronDown, Images } from 'lucide-react';
import AdjuntarFotos from '../AdjuntarFotos';
import { MAX_FOTOS_EQUIPO } from '../../../utils/limitesFotos';

const CAMPOS_TEXTO = [
  { campo: 'nombre', etiqueta: 'Nombre del equipo', max: 150 },
  { campo: 'placa_institucional', etiqueta: 'Placa institucional', max: 100 },
  { campo: 'numero_serie', etiqueta: 'Número de serie', max: 100 },
  { campo: 'marca', etiqueta: 'Marca', max: 100 },
  { campo: 'modelo', etiqueta: 'Modelo', max: 100 },
  { campo: 'ubicacion_detalle', etiqueta: 'Ubicación detallada', max: 255 },
];

export default function FilaImportacion({
  fila,
  seleccionada,
  catalogos,
  sedes,
  sedeFila,
  ocupado,
  ampliados,
  nombreCatalogo,
  onSeleccionar,
  onCampo,
  onSede,
  onLaboratorio,
  onFilas,
  onError,
  onAmpliar,
}) {
  return (
    <article className="imp-equipo" key={fila.fila}>
      <div className="imp-equipo-encabezado">
        <label className="imp-equipo-seleccion">
          <input
            type="checkbox"
            checked={seleccionada}
            onChange={(evento) => onSeleccionar(fila.fila, evento.target.checked)}
          />

          <span>
            <strong>{fila.nombre || 'Equipo sin nombre'}</strong>
            <small>
              Fila {fila.fila} · {fila.placa_institucional || 'Sin placa'}
            </small>
          </span>
        </label>

        <span
          className={
            fila.modificado
              ? 'imp-etiqueta'
              : fila.errores?.length
                ? 'imp-etiqueta imp-etiqueta-error'
                : 'imp-etiqueta imp-etiqueta-valido'
          }
        >
          {fila.modificado
            ? 'Pendiente de revalidar'
            : fila.errores?.length
              ? 'Requiere revisión'
              : 'Validación inicial correcta'}
        </span>
      </div>

      {!fila.modificado && fila.errores?.length > 0 && (
        <ul className="imp-errores-fila">
          {fila.errores.map((mensaje, indice) => (
            <li key={indice}>{mensaje}</li>
          ))}
        </ul>
      )}

      <p className="imp-datos-resumen">
        {nombreCatalogo(catalogos.categorias, 'id_categoria', fila.id_categoria) || 'Sin categoría'}
        {' · '}
        {nombreCatalogo(catalogos.estados, 'id_estado', fila.id_estado) || 'Sin estado'}
        {' · '}
        {nombreCatalogo(catalogos.laboratorios, 'id_laboratorio', fila.id_laboratorio) ||
          'Sin laboratorio'}
      </p>

      <details className="imp-fotos-revision">
        <summary>
          <span>
            <Images size={15} aria-hidden="true" /> Fotos (
            {(fila.imagenes?.length || 0) + (fila.adjuntos?.length || 0)}) · ver, agregar o quitar
          </span>
          <ChevronDown size={16} aria-hidden="true" />
        </summary>
        <div className="fotos-galeria">
          {(fila.imagenes || []).map((imagen, i) => (
            <figure key={i}>
              <img
                src={`data:${imagen.mime};base64,${imagen.base64}`}
                alt={`Foto extraída del Excel para ${fila.nombre || 'este equipo'}`}
              />
              <figcaption>{imagen.nombre}</figcaption>
              <button
                type="button"
                className="btn btn-secundario btn-sm"
                onClick={() =>
                  onFilas((anteriores) =>
                    anteriores.map((f) =>
                      f.fila === fila.fila
                        ? { ...f, imagenes: f.imagenes.filter((_, n) => n !== i) }
                        : f
                    )
                  )
                }
              >
                Quitar foto del Excel
              </button>
            </figure>
          ))}
        </div>
        <AdjuntarFotos
          archivos={fila.adjuntos || []}
          disabled={ocupado}
          onChange={(archivos) => {
            if (archivos.length + (fila.imagenes?.length || 0) > MAX_FOTOS_EQUIPO) {
              onError(`Máximo ${MAX_FOTOS_EQUIPO} fotos por equipo, contando las del Excel.`);
              return;
            }
            onFilas((anteriores) =>
              anteriores.map((f) => (f.fila === fila.fila ? { ...f, adjuntos: archivos } : f))
            );
          }}
        />
      </details>
      <details className="imp-detalles">
        <summary>
          <span>Ver y editar datos</span>
          <ChevronDown size={16} aria-hidden="true" />
        </summary>

        {Object.values(fila.originales || {}).some(Boolean) && (
          <div className="imp-originales">
            <strong>Datos originales del archivo</strong>

            {Object.entries(fila.originales)
              .filter(([, valor]) => Boolean(valor))
              .map(([campo, valor]) => (
                <p key={campo}>
                  <span>
                    {campo === 'anio_modelo'
                      ? 'Año y modelo'
                      : campo === 'categoria'
                        ? 'Categoría'
                        : campo === 'laboratorio'
                          ? 'Laboratorio'
                          : campo === 'sede'
                            ? 'Sede'
                            : 'Estado'}
                    :
                  </span>{' '}
                  {valor}
                </p>
              ))}
          </div>
        )}

        <div className="imp-campos">
          {CAMPOS_TEXTO.map(({ campo, etiqueta, max }) => (
            <label className="imp-campo" key={campo}>
              <span>
                {etiqueta}
                {campo === 'nombre' ? ' *' : ''}
              </span>

              <input
                type="text"
                maxLength={max}
                value={fila[campo] ?? ''}
                onChange={(evento) => onCampo(fila.fila, campo, evento.target.value)}
              />
            </label>
          ))}

          <label className="imp-campo">
            <span>Año</span>

            <input
              type="number"
              min="1900"
              max="2100"
              step="1"
              value={fila.anio ?? ''}
              onChange={(evento) => onCampo(fila.fila, 'anio', evento.target.value)}
            />
          </label>

          <label className="imp-campo">
            <span className="mod-etiqueta">
              Categoría{' '}
              <span className="mod-requerido" aria-hidden="true">
                *
              </span>
            </span>

            <select
              value={fila.id_categoria ?? ''}
              onChange={(evento) =>
                onCampo(
                  fila.fila,
                  'id_categoria',
                  evento.target.value ? Number(evento.target.value) : null
                )
              }
            >
              <option value="">Seleccione una categoría</option>

              {catalogos.categorias.map((categoria) => (
                <option key={categoria.id_categoria} value={categoria.id_categoria}>
                  {categoria.nombre}
                </option>
              ))}
            </select>
          </label>

          <label className="imp-campo">
            <span className="mod-etiqueta">
              Estado{' '}
              <span className="mod-requerido" aria-hidden="true">
                *
              </span>
            </span>

            <select
              value={fila.id_estado ?? ''}
              onChange={(evento) =>
                onCampo(
                  fila.fila,
                  'id_estado',
                  evento.target.value ? Number(evento.target.value) : null
                )
              }
            >
              <option value="">Seleccione un estado</option>

              {catalogos.estados.map((estado) => (
                <option key={estado.id_estado} value={estado.id_estado}>
                  {estado.nombre}
                </option>
              ))}
            </select>
          </label>

          <label className="imp-campo">
            <span>Sede</span>

            <select
              value={sedeFila ?? ''}
              onChange={(evento) =>
                onSede(fila.fila, evento.target.value ? Number(evento.target.value) : null)
              }
            >
              <option value="">Seleccione una sede</option>

              {sedes.map((sede) => (
                <option key={sede.id_sede} value={sede.id_sede}>
                  {sede.nombre}
                </option>
              ))}
            </select>
          </label>

          <label className="imp-campo">
            <span className="mod-etiqueta">
              Laboratorio autorizado{' '}
              <span className="mod-requerido" aria-hidden="true">
                *
              </span>
            </span>

            <select
              value={fila.id_laboratorio ?? ''}
              onChange={(evento) =>
                onLaboratorio(fila.fila, evento.target.value ? Number(evento.target.value) : null)
              }
            >
              <option value="">Seleccione un laboratorio</option>

              {catalogos.laboratorios
                .filter((laboratorio) => !sedeFila || laboratorio.id_sede === sedeFila)
                .map((laboratorio) => (
                  <option key={laboratorio.id_laboratorio} value={laboratorio.id_laboratorio}>
                    {laboratorio.codigo} · {laboratorio.nombre}
                  </option>
                ))}
            </select>
          </label>

          {[
            ['caracteristicas', 'Características'],
            ['comentarios', 'Comentarios'],
          ].map(([campo, etiqueta]) => {
            const ampliado = Boolean(ampliados[campo]);
            const idCampo = `imp-${campo}-${fila.fila}`;

            return (
              <div className="imp-campo imp-campo-ancho" key={campo}>
                <label htmlFor={idCampo}>{etiqueta}</label>
                <textarea
                  id={idCampo}
                  className={`imp-texto-expandible${ampliado ? ' imp-texto-expandible--ampliado' : ''}`}
                  rows={ampliado ? 12 : 4}
                  maxLength={10000}
                  value={fila[campo] ?? ''}
                  onChange={(evento) => onCampo(fila.fila, campo, evento.target.value)}
                />
                <button
                  type="button"
                  className="imp-ampliar-campo"
                  aria-controls={idCampo}
                  aria-expanded={ampliado}
                  aria-label={`${ampliado ? 'Reducir' : 'Ampliar'} campo de ${etiqueta.toLowerCase()}`}
                  onClick={() => onAmpliar(campo)}
                >
                  {ampliado ? 'Reducir campo' : 'Ampliar campo'}
                  <ChevronDown
                    size={15}
                    aria-hidden="true"
                    className={ampliado ? 'imp-flecha-arriba' : ''}
                  />
                </button>
              </div>
            );
          })}
        </div>
      </details>
    </article>
  );
}
