import { useState } from 'react';

export default function RelevamientosList({
  relevamientos,
  activeId,
  onSelectRelevamiento,
  onReopenRelevamiento,
  onDeleteRelevamiento
}) {
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  if (!relevamientos || relevamientos.length === 0) {
    return (
      <div className="empty-state">
        <p>Todavía no hay listados de áreas creados.</p>
        <span>Ingresá un nombre de área arriba y tocá "Crear" para empezar.</span>
      </div>
    );
  }

  return (
    <div className="rel-list">
      {relevamientos.map((rel) => {
        const isClosed = rel.estado === 'cerrado';
        const isSelected = rel.id === activeId;
        const fechaTexto = new Date(rel.fechaCreacion).toLocaleDateString('es-AR', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric'
        });

        return (
          <div
            key={rel.id}
            className={`rel-card ${isSelected ? 'is-selected' : ''} ${
              isClosed ? 'is-closed' : 'is-open'
            }`}
          >
            <button
              type="button"
              className="rel-card-main"
              onClick={() => onSelectRelevamiento(rel.id)}
            >
              <div className="rel-card-top">
                <strong className="rel-area-title">{rel.area}</strong>
                <span className={`status-pill ${isClosed ? 'pill-closed' : 'pill-open'}`}>
                  {isClosed ? 'Cerrado' : 'Abierto'}
                </span>
              </div>
              <span className="rel-date">Creado: {fechaTexto}</span>
            </button>

            <div className="rel-card-actions">
              {isClosed && (
                <button
                  type="button"
                  className="btn-reopen"
                  onClick={() => onReopenRelevamiento(rel)}
                >
                  Reabrir
                </button>
              )}

              {confirmDeleteId === rel.id ? (
                <div className="confirm-inline">
                  <button
                    type="button"
                    className="btn-danger-solid"
                    onClick={() => {
                      onDeleteRelevamiento(rel.id);
                      setConfirmDeleteId(null);
                    }}
                  >
                    Confirmar borrar
                  </button>
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => setConfirmDeleteId(null)}
                  >
                    No
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="btn-danger-ghost"
                  onClick={() => setConfirmDeleteId(rel.id)}
                >
                  Eliminar
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}