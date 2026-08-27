import React, { useState, useRef } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db/db';
import { buscarBienLocal, procesarCSVManual, exportarReporte } from './services/inventarioService';
import Scanner from './components/Scanner';
import { QrCode, Upload, Share2, Plus, Lock, Unlock, Keyboard, X } from 'lucide-react';
import './App.css';

export default function App() {
  const [cargandoCSV, setCargandoCSV] = useState(false);
  const [mensajeSync, setMensajeSync] = useState('');
  const [exportando, setExportando] = useState(false);
  const fileInputRef = useRef(null);

  const procesandoRef = useRef(false);

  // Relevamientos guardados en IndexedDB
  const relevamientos = useLiveQuery(() => db.relevamientos.toArray()) || [];
  const totalBienesDB = useLiveQuery(() => db.catalogo_bienes.count()) || 0;

  // Estado del relevamiento activo
  const [relActivo, setRelActivo] = useState(null);
  const [nuevoTitulo, setNuevoTitulo] = useState('');
  const [mostrarScanner, setMostrarScanner] = useState(false);
  const [ingresoManual, setIngresoManual] = useState('');
  const [seleccionadosMail, setSeleccionadosMail] = useState([]);
  const [ultimoEscaneado, setUltimoEscaneado] = useState(null);

  const [pendienteAgregar, setPendienteAgregar] = useState(null);
  const [descripcionManual, setDescripcionManual] = useState('');

  // Carga manual de CSV
  const handleBotonCargarClick = () => {
    if (fileInputRef.current) fileInputRef.current.click();
  };

  const handleArchivoSeleccionado = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setCargandoCSV(true);
    setMensajeSync('Procesando datos del archivo CSV...');

    try {
      const res = await procesarCSVManual(file);
      setMensajeSync(`¡Éxito! ${res.total} bienes cargados al celular.`);
    } catch (err) {
      setMensajeSync(`Error: ${err.message}`);
    } finally {
      setCargandoCSV(false);
      e.target.value = '';
    }
  };

  // Crear o Reabrir Relevamiento
  const iniciarRelevamiento = async (e) => {
    e.preventDefault();
    if (!nuevoTitulo.trim()) return;

    const nuevo = {
      id: 'rev_' + Date.now(),
      titulo: nuevoTitulo.trim(),
      fecha_inicio: new Date().toISOString(),
      estado: 'EN_CURSO',
      items: []
    };

    await db.relevamientos.add(nuevo);
    setRelActivo(nuevo);
    setNuevoTitulo('');
  };

  const reabrirRelevamiento = async (rel) => {
    rel.estado = 'EN_CURSO';
    await db.relevamientos.put(rel);
    setRelActivo(rel);
  };

  const cerrarRelevamiento = async () => {
    if (!relActivo) return;
    const actualizado = { ...relActivo, estado: 'CERRADO' };
    await db.relevamientos.put(actualizado);
    setRelActivo(null);
    setMostrarScanner(false);
    setPendienteAgregar(null);
  };

  const agregarItemARelevamiento = async (relFresco, item) => {
    const nuevosItems = [item, ...(relFresco.items || [])];
    const relActualizado = { ...relFresco, items: nuevosItems };
    await db.relevamientos.put(relActualizado);
    setRelActivo(relActualizado);
    return relActualizado;
  };

  // Procesa cada lectura (de cámara o ingreso manual)
  const procesarLectura = async (textoQR) => {
    if (!relActivo || !textoQR || procesandoRef.current) return;

    procesandoRef.current = true;

    try {
      const relFresco = await db.relevamientos.get(relActivo.id);
      if (!relFresco) return;

      const bien = await buscarBienLocal(textoQR);

      if (!bien) {
        setUltimoEscaneado({
          alerta: '⚠️ CÓDIGO INVÁLIDO: No se detectaron los 5 dígitos de inventario'
        });
        setPendienteAgregar(null);
        return;
      }

      const itemsActuales = relFresco.items || [];
      const yaExiste = itemsActuales.some(
        i => String(i.inventario_nro) === String(bien.inventario_nro) &&
             (i.sufijo || '').toUpperCase() === (bien.sufijo || '').toUpperCase()
      );

      if (yaExiste) {
        setUltimoEscaneado({
          ...bien,
          alerta: `¡ALERTA: EL BIEN ${bien.inventario_nro}${bien.sufijo || ''} YA FUE ESCANEADO EN ESTA SESIÓN!`
        });
        setPendienteAgregar(null);
        return;
      }

      if (bien.origen === 'NO_ENCONTRADO') {
        setUltimoEscaneado({
          ...bien,
          alerta: `⚠️ BIEN NO REGISTRADO EN LA BASE (${bien.inventario_nro}${bien.sufijo || ''})`
        });
        setPendienteAgregar({ inventario_nro: bien.inventario_nro, sufijo: bien.sufijo });
        setDescripcionManual('');
        return;
      }

      await agregarItemARelevamiento(relFresco, bien);
      setUltimoEscaneado({ ...bien, alerta: null });
      setPendienteAgregar(null);

      // Opcional: Ocultar la sección del scanner una vez leído con éxito
      setMostrarScanner(false);

    } finally {
      setTimeout(() => {
        procesandoRef.current = false;
      }, 400);
    }
  };

  const confirmarAltaManual = async () => {
    if (!pendienteAgregar || !relActivo) return;

    const relFresco = await db.relevamientos.get(relActivo.id);
    if (!relFresco) return;

    const nuevoItem = {
      inventario_nro: pendienteAgregar.inventario_nro,
      sufijo: pendienteAgregar.sufijo,
      descripcion: descripcionManual.trim() || 'Bien sin registrar en base de datos',
      area: 'SIN REGISTRAR',
      ubicacion: '',
      origen: 'AGREGADO_MANUAL'
    };

    await agregarItemARelevamiento(relFresco, nuevoItem);
    setUltimoEscaneado({ ...nuevoItem, alerta: null });
    setPendienteAgregar(null);
    setDescripcionManual('');
  };

  const cancelarAltaManual = () => {
    setPendienteAgregar(null);
    setDescripcionManual('');
    setUltimoEscaneado(null);
  };

  const toggleSeleccion = (id) => {
    setSeleccionadosMail(prev =>
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  };

  const handleExportar = async () => {
    const aEnviar = relevamientos.filter(r => seleccionadosMail.includes(r.id));
    if (aEnviar.length === 0) return alert("Seleccioná al menos un relevamiento de la lista.");

    setExportando(true);
    try {
      await exportarReporte(aEnviar);
    } catch (err) {
      alert("Error al exportar: " + err.message);
    } finally {
      setExportando(false);
    }
  };

  return (
    <div className="app">
      {/* ENCABEZADO Y BTN CARGAR CSV LOCAL */}
      <header className="header">
        <h2 className="header-title">📱 Relevamiento Patrimonial</h2>
        <p className="header-subtitle">
          Base local: <strong>{totalBienesDB}</strong> bienes cargados
        </p>

        <input
          type="file"
          accept=".csv,text/csv"
          ref={fileInputRef}
          onChange={handleArchivoSeleccionado}
          style={{ display: 'none' }}
        />

        <button
          onClick={handleBotonCargarClick}
          disabled={cargandoCSV}
          className="btn btn-success btn-block"
        >
          <Upload size={18} /> {cargandoCSV ? 'Cargando archivo...' : 'Cargar respaldo CSV local'}
        </button>
        {mensajeSync && <p className="sync-message">{mensajeSync}</p>}
      </header>

      {/* VISTA 1: SESIÓN DE RELEVAMIENTO ACTIVA */}
      {relActivo ? (
        <div className="card">
          <div className="card-header-row">
            <h3 className="section-title">{relActivo.titulo}</h3>
            <button onClick={cerrarRelevamiento} className="btn btn-danger">
              <Lock size={16} /> Cerrar
            </button>
          </div>

          <p className="feedback-meta" style={{ marginBottom: 15 }}>
            Escaneados: <strong>{relActivo.items.length} bienes</strong>
          </p>

          <div className="rel-body">
            <div className="rel-controls">
              
              {/* CONTROLES DE ESCANEO */}
              <div style={{ display: 'flex', gap: '10px', marginBottom: '15px' }}>
                <button
                  onClick={() => setMostrarScanner(!mostrarScanner)}
                  className={`btn btn-block ${mostrarScanner ? 'btn-muted' : 'btn-success'}`}
                >
                  <QrCode size={20} /> {mostrarScanner ? 'Ocultar Panel Cámara' : 'Abrir Escáner QR / Barras'}
                </button>
              </div>

              {/* VISOR CÁMARA */}
              {mostrarScanner && (
                <div className="scanner-frame" style={{ marginBottom: '15px' }}>
                  <Scanner onScanSuccess={(txt) => {
                    procesarLectura(txt);
                  }} />
                </div>
              )}

              {/* INGRESO MANUAL POR N° INVENTARIO */}
              <form onSubmit={(e) => {
                e.preventDefault();
                if (ingresoManual) {
                  procesarLectura(ingresoManual);
                  setIngresoManual('');
                }
              }} className="input-row" style={{ marginBottom: 15 }}>
                <input
                  type="text"
                  placeholder="N° inventario manual..."
                  value={ingresoManual}
                  onChange={(e) => setIngresoManual(e.target.value)}
                  className="input"
                />
                <button type="submit" className="btn btn-primary">
                  <Keyboard size={18} />
                </button>
              </form>

              {/* ÚLTIMO ITEM ESCANEADO */}
              {ultimoEscaneado && (
                <div className={`feedback-box ${ultimoEscaneado.alerta ? 'error' : 'ok'}`}>
                  <strong className={`feedback-title ${ultimoEscaneado.alerta ? 'error' : 'ok'}`}>
                    {ultimoEscaneado.alerta || '✓ Bien registrado:'}
                  </strong>
                  {ultimoEscaneado.inventario_nro && (
                    <>
                      <div className="feedback-item">
                        {ultimoEscaneado.inventario_nro}{ultimoEscaneado.sufijo} - {ultimoEscaneado.descripcion}
                      </div>
                      <div className="feedback-meta">
                        Área: <strong>{ultimoEscaneado.area}</strong> | Ubicación: <strong>{ultimoEscaneado.ubicacion || 'N/A'}</strong>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* PANEL DE ALTA MANUAL */}
              {pendienteAgregar && (
                <div className="add-manual-panel">
                  <label className="label">
                    Descripción del bien {pendienteAgregar.inventario_nro}{pendienteAgregar.sufijo}
                  </label>
                  <input
                    type="text"
                    placeholder="Ej: Silla de oficina negra"
                    value={descripcionManual}
                    onChange={(e) => setDescripcionManual(e.target.value)}
                    className="input"
                    autoFocus
                  />
                  <div className="add-manual-actions">
                    <button onClick={confirmarAltaManual} className="btn btn-warning">
                      <Plus size={16} /> Agregar al relevamiento
                    </button>
                    <button onClick={cancelarAltaManual} className="btn btn-ghost">
                      <X size={16} /> Descartar
                    </button>
                  </div>
                </div>
              )}

            </div>

            <div className="rel-items-panel">
              <h4 className="section-title">Items en esta área ({relActivo.items.length}):</h4>
              <div className="item-list">
                {relActivo.items.map((item, idx) => (
                  <div key={idx} className="item-row">
                    <div>
                      <div className="item-main">{item.inventario_nro}{item.sufijo} - {item.descripcion}</div>
                      <div className="item-meta">
                        Área: {item.area} | Ubicación: {item.ubicacion || 'N/A'}
                      </div>
                    </div>
                    {item.origen === 'AGREGADO_MANUAL' && (
                      <span className="badge badge-manual">Manual</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : (

        /* VISTA 2: LISTADO DE RELEVAMIENTOS Y CREACIÓN */
        <div className="view-inicio">
          <div className="card">
            <h3 className="section-title" style={{ marginBottom: 10 }}>Iniciar nuevo relevamiento</h3>
            <form onSubmit={iniciarRelevamiento} className="input-row">
              <input
                type="text"
                placeholder="Título/Área (ej: Oficina 101)..."
                value={nuevoTitulo}
                onChange={(e) => setNuevoTitulo(e.target.value)}
                className="input"
              />
              <button type="submit" className="btn btn-success">
                <Plus size={18} /> Iniciar
              </button>
            </form>
          </div>

          <div className="card">
            <div className="card-header-row">
              <h3 className="section-title">Relevamientos guardados</h3>
              {relevamientos.length > 0 && (
                <button onClick={handleExportar} disabled={exportando} className="btn btn-info">
                  <Share2 size={16} /> {exportando ? 'Exportando...' : `Exportar (${seleccionadosMail.length})`}
                </button>
              )}
            </div>

            {relevamientos.length === 0 ? (
              <p className="empty-state">No hay relevamientos cargados hoy.</p>
            ) : (
              relevamientos.map(r => (
                <div key={r.id} className="rel-row">
                  <input
                    type="checkbox"
                    checked={seleccionadosMail.includes(r.id)}
                    onChange={() => toggleSeleccion(r.id)}
                    className="rel-checkbox"
                  />
                  <div style={{ flex: 1 }}>
                    <div className="rel-title">{r.titulo}</div>
                    <div className="rel-meta">
                      {r.items.length} bienes | {new Date(r.fecha_inicio).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </div>
                  <button onClick={() => reabrirRelevamiento(r)} className="btn btn-warning">
                    <Unlock size={14} /> Reabrir
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}