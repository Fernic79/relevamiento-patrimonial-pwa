import { useState, useEffect } from 'react';
import { normalizeRawCode } from '../utils/codeNormalizer';

export default function ManualItemModal({
  initialCode = '',
  defaultArea = '',
  onCancel,
  onSaveManualItem
}) {
  const [codigoInput, setCodigoInput] = useState(initialCode);
  const [sufijo, setSufijo] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [area, setArea] = useState(defaultArea);
  const [ubicacion, setUbicacion] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const cleaned = normalizeRawCode(initialCode);
    const match = cleaned.match(/^(\d+)([A-Z0-9]*)$/);
    if (match) {
      setCodigoInput(match[1]);
      setSufijo(match[2]);
    } else {
      setCodigoInput(cleaned);
      setSufijo('');
    }
  }, [initialCode]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const numLimpio = codigoInput.trim().toUpperCase();
    if (!numLimpio) {
      setError('Ingresá el número de inventario.');
      return;
    }

    onSaveManualItem({
      inventario_nro: numLimpio,
      sufijo: sufijo.trim().toUpperCase(),
      descripcion: descripcion.trim() || 'Item cargado manualmente',
      area: area.trim() || defaultArea,
      ubicacion: ubicacion.trim() || '-',
      esManual: true
    });
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-card">
        <div className="modal-header">
          <div>
            <span className="modal-eyebrow badge-manual">
              Carga manual (no modifica el CSV)
            </span>
            <h2>Registrar ítem manualmente</h2>
          </div>
          <button type="button" className="btn-ghost" onClick={onCancel}>
            Cancelar
          </button>
        </div>

        <p className="modal-help">
          Este código no figura en la base CSV cargada. Se agregará solo a este listado
          marcado como <strong>CARGA MANUAL</strong>.
        </p>

        {error && <div className="alert-error">{error}</div>}

        <form onSubmit={handleSubmit} className="form-stack">
          <div className="form-row-2">
            <label className="field">
              <span>Número de inventario *</span>
              <input
                type="text"
                value={codigoInput}
                onChange={(e) => setCodigoInput(e.target.value)}
                placeholder="Ej. 15645"
                autoFocus
              />
            </label>

            <label className="field">
              <span>Sufijo</span>
              <input
                type="text"
                value={sufijo}
                onChange={(e) => setSufijo(e.target.value)}
                placeholder="Ej. R o M"
              />
            </label>
          </div>

          <label className="field">
            <span>Descripción</span>
            <input
              type="text"
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              placeholder="Ej. Escritorio metálico / Monitor"
            />
          </label>

          <label className="field">
            <span>Área</span>
            <input
              type="text"
              value={area}
              onChange={(e) => setArea(e.target.value)}
              placeholder="Área del bien"
            />
          </label>

          <label className="field">
            <span>Ubicación</span>
            <input
              type="text"
              value={ubicacion}
              onChange={(e) => setUbicacion(e.target.value)}
              placeholder="Ej. Piso 2 - Sector archivo"
            />
          </label>

          <div className="modal-footer">
            <button type="button" className="btn-secondary" onClick={onCancel}>
              Cancelar
            </button>
            <button type="submit" className="btn-primary">
              Agregar al listado
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}