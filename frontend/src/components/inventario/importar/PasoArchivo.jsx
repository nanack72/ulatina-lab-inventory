import { useState } from 'react';
import { Check, FileSpreadsheet } from 'lucide-react';

export default function PasoArchivo({ archivo, ocupado, onArchivo, onError }) {
  const [arrastrando, setArrastrando] = useState(false);

  return (
    <>
      <div
        className={`imp-carga ${arrastrando ? 'imp-carga-activa' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          if (!ocupado) setArrastrando(true);
        }}
        onDragLeave={() => setArrastrando(false)}
        onDrop={(e) => {
          e.preventDefault();
          setArrastrando(false);
          if (ocupado) return;
          if (e.dataTransfer.files.length !== 1) {
            onError('Arrastre un único archivo Excel.');
            return;
          }
          onArchivo(e.dataTransfer.files[0]);
        }}
      >
        <FileSpreadsheet size={38} aria-hidden="true" />

        <label htmlFor="imp-archivo">Arrastre su Excel aquí o selecciónelo</label>

        <input
          id="imp-archivo"
          name="archivo"
          type="file"
          accept=".xlsx"
          disabled={ocupado}
          onChange={(evento) => {
            onArchivo(evento.target.files?.[0] ?? null);
          }}
        />

        <p role="status" className={archivo ? 'imp-archivo-elegido' : ''}>
          {archivo ? (
            <>
              <Check size={14} aria-hidden="true" />
              {archivo.name}
            </>
          ) : (
            'Ningún archivo seleccionado'
          )}
        </p>
        <p>Formato .xlsx · Máximo 5 MB y 200 equipos.</p>
      </div>

      <ul className="imp-instrucciones">
        <li>
          Se lee la hoja <strong>Inventario</strong>; las filas que solo tienen numeración se
          ignoran.
        </li>
        <li>Categoría, estado y laboratorio se pueden ajustar en la revisión.</li>
        <li>
          Las fotos pegadas en la hoja se asocian a la fila donde empieza su esquina superior
          izquierda. Revíselas antes de guardar. Los tickets no se importan.
        </li>
      </ul>
    </>
  );
}
