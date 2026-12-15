import { useState, useEffect } from 'react';
import { buildMailtoLink, shareOrDownloadTxt } from '../utils/txtExporter';

export default function RelevamientoDetail({
  relevamiento,
  items,
  feedbackMsg,
  onOpenScanner,
  onOpenManualModal,
  onDeleteItem,
  onCloseRelevamiento,
  onReopenRelevamiento,
  onSaveObservaciones
}) {
  const [observaciones, setObservaciones] = useState(relevamiento?.observaciones || '');
  const [obsSavedNotice, setObsSavedNotice] = useState(false);
  const [exportNotice, setExportNotice] = useState('');

  useEffect(() => {
    setObservaciones(relevamiento?.observaciones || '');
    setObsSavedNotice(false);
    setExportNotice('');
  }, [relevamiento?.id, relevamiento?.observaciones]);

  if (!relevamiento) {
    return null;
  }

  const isClosed = relevamiento.estado === 'cerrado';

  const handleObservacionesChange = async (e) => {
    const val = e.target.value;
    setObservaciones(val);
    setObsSavedNotice(false);
    await onSaveObservaciones(relevamiento, val);
    setObsSavedNotice(true);
  };

  const handleExportTxt = async () => {
    try {
      const mode = await shareOrDownloadTxt(relevamiento, items);
      setExportNotice(
        mode === 'shared'
          ? 'Archivo .txt listo para enviar por Mail o compartir.'
          : 'Archivo .txt descargado en el dispositivo.'
      );
    } catch {
      setExportNotice('No se pudo generar el archivo .txt.');
    }
  };

  return (
    <section className="detail-panel">
      <div className="detail-header">
        <div>
          <span className={`status-pill ${isClosed ? 'pill-closed' : 'pill-open'}`}>
            {isClosed ? 'Listado cerrado' : 'Listado abierto'}
          </span>
          <h2 className="detail-title">{relevamiento.area}</h2>
          <p className="detail-subtitle">
            {items.length} {items.length === 1 ? 'ítem registrado' : 'ítems registrados'}
          </p>
        </div>

        <div className="detail-top-actions">
          {!isClosed ? (
            <button
              type="button"
              className="btn-secondary"
              onClick={() => onCloseRelevamiento(relevamiento)}
            >
              Cerrar
            </button>
          ) : (
            <button
              type="button"
              className="btn-reopen"
              onClick={() => onReopenRelevamiento(relevamiento)}
            >
              Reabrir
            </button>
          )}
        </div>
      </div>

      {!isClosed && (
        <div className="scan-toolbar">
          <button
            type="button"
            className="btn-primary btn-lg"
            onClick={onOpenScanner}
          >
            Escanear código / QR
          </button>
          <button
            type="button"
            className="btn-outline"
            onClick={() => onOpenManualModal('')}
          >
            + Carga manual
          </button>
        </div>
      )}

      {feedbackMsg && (
        <div className={`feedback-banner is-${feedbackMsg.type}`}>
          {feedbackMsg.text}
        </div>
      )}

      <div className="scanned-stack">
        {items.length === 0 ? (
          <div className="empty-items">
            Aún no hay códigos escaneados ni cargados en esta área.
          </div>
        ) : (
          items.map((item, idx) => (
            <article
              key={item.id}
              className={`scanned-item-card ${item.esManual ? 'is-manual-item' : ''}`}
            >
              <div className="scanned-item-head">
                <span className="item-index">#{idx + 1}</span>
                <span
                  className={`manual-badge ${
                    item.esManual ? 'badge-manual' : 'badge-csv'
                  }`}
                >
                  carga manual: {item.esManual ? 'SI' : 'NO'}
                </span>
                {!isClosed && (
                  <button
                    type="button"
                    className="btn-icon-remove"
                    onClick={() => onDeleteItem(item.id)}
                    aria-label="Quitar ítem"
                  >
                    Quitar
                  </button>
                )}
              </div>

              <div className="item-fields-list">
                <div>
                  <strong>inventario_nro:</strong> {item.inventario_nro || '-'}
                </div>
                <div>
                  <strong>sufijo:</strong> {item.sufijo || '-'}
                </div>
                <div>
                  <strong>descripcion:</strong> {item.descripcion || '-'}
                </div>
                <div>
                  <strong>area:</strong> {item.area || '-'}
                </div>
                <div>
                  <strong>ubicacion:</strong> {item.ubicacion || '-'}
                </div>
              </div>
            </article>
          ))
        )}
      </div>

      <div className="observaciones-box">
        <div className="obs-header">
          <label htmlFor="obs-textarea">
            <strong>Observaciones del listado</strong>
          </label>
          {obsSavedNotice && <span className="obs-saved">Guardado</span>}
        </div>
        <textarea
          id="obs-textarea"
          rows={3}
          value={observaciones}
          disabled={isClosed}
          onChange={handleObservacionesChange}
          placeholder="Ej. Falta el nro 4595, se encontraron bienes de otra área..."
        />
      </div>

      <div className="export-bar">
        <button
          type="button"
          className="btn-primary"
          onClick={handleExportTxt}
        >
          Exportar / Compartir .TXT
        </button>

        <a
          className="btn-secondary link-btn"
          href={buildMailtoLink(relevamiento, items)}
        >
          Abrir correo (Mail)
        </a>
      </div>

      {exportNotice && <p className="export-notice">{exportNotice}</p>}
    </section>
  );
}