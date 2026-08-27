import React, { useState, useRef } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "./db/db";
import {
  buscarBienLocal,
  procesarCSVManual,
  exportarReporte,
} from "./services/inventarioService";
import Scanner from "./components/Scanner";
import {
  QrCode,
  Upload,
  Share2,
  Plus,
  Lock,
  Unlock,
  Keyboard,
  X,
  Trash2,
} from "lucide-react";
import "./App.css";

export default function App() {
  const [cargandoCSV, setCargandoCSV] = useState(false);
  const [mensajeSync, setMensajeSync] = useState("");
  const [exportando, setExportando] = useState(false);
  const fileInputRef = useRef(null);

  const procesandoRef = useRef(false);

  // Relevamientos guardados en IndexedDB
  const relevamientos = useLiveQuery(() => db.relevamientos.toArray()) || [];
  const totalBienesDB = useLiveQuery(() => db.catalogo_bienes.count()) || 0;

  // Estado del relevamiento activo
  const [relActivo, setRelActivo] = useState(null);
  const [nuevoTitulo, setNuevoTitulo] = useState("");
  const [mostrarScanner, setMostrarScanner] = useState(false);
  const [ingresoManual, setIngresoManual] = useState("");
  const [seleccionadosMail, setSeleccionadosMail] = useState([]);
  const [ultimoEscaneado, setUltimoEscaneado] = useState(null);

  const [pendienteAgregar, setPendienteAgregar] = useState(null);
  const [descripcionManual, setDescripcionManual] = useState("");

  const handleBotonCargarClick = () => {
    if (fileInputRef.current) fileInputRef.current.click();
  };

  const handleArchivoSeleccionado = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setCargandoCSV(true);
    setMensajeSync("Procesando datos del archivo CSV...");

    try {
      const res = await procesarCSVManual(file);
      setMensajeSync(`¡Éxito! ${res.total} bienes cargados al celular.`);
    } catch (err) {
      setMensajeSync(`Error: ${err.message}`);
    } finally {
      setCargandoCSV(false);
      e.target.value = "";
    }
  };

  const iniciarRelevamiento = async (e) => {
    e.preventDefault();
    if (!nuevoTitulo.trim()) return;

    const nuevo = {
      id: "rev_" + Date.now(),
      titulo: nuevoTitulo.trim(),
      fecha_inicio: new Date().toISOString(),
      estado: "EN_CURSO",
      observaciones: "", // Nuevo campo
      items: [],
    };

    await db.relevamientos.add(nuevo);
    setRelActivo(nuevo);
    setNuevoTitulo("");
  };

  const reabrirRelevamiento = async (rel) => {
    rel.estado = "EN_CURSO";
    await db.relevamientos.put(rel);
    setRelActivo(rel);
  };

  const cerrarRelevamiento = async () => {
    if (!relActivo) return;
    const actualizado = { ...relActivo, estado: "CERRADO" };
    await db.relevamientos.put(actualizado);
    setRelActivo(null);
    setMostrarScanner(false);
    setPendienteAgregar(null);
  };

  // NUEVA FUNCIONALIDAD 1: Eliminar relevamiento con confirmación
  const eliminarRelevamiento = async (id, titulo) => {
    const confirmado = window.confirm(
      `⚠️ ¿Estás seguro de que deseas ELIMINAR el relevamiento "${titulo}"?\n\nEsta acción no se puede deshacer y se borrarán todos los items asociados.`,
    );
    if (confirmado) {
      await db.relevamientos.delete(id);
      // Si por casualidad se elimina el que está activo (aunque lo ocultamos en la UI), lo limpiamos
      if (relActivo && relActivo.id === id) {
        setRelActivo(null);
        setMostrarScanner(false);
      }
    }
  };

  // NUEVA FUNCIONALIDAD 2: Actualizar observaciones en tiempo real
  const actualizarObservaciones = async (texto) => {
    if (!relActivo) return;
    const actualizado = { ...relActivo, observaciones: texto };
    setRelActivo(actualizado); // Actualiza la UI inmediatamente
    await db.relevamientos.put(actualizado); // Guarda en Dexie
  };

  const agregarItemARelevamiento = async (relFresco, item) => {
    const nuevosItems = [item, ...(relFresco.items || [])];
    const relActualizado = { ...relFresco, items: nuevosItems };
    await db.relevamientos.put(relActualizado);
    setRelActivo(relActualizado);
    return relActualizado;
  };

  const procesarLectura = async (textoQR) => {
    if (!relActivo || !textoQR || procesandoRef.current) return;
    procesandoRef.current = true;

    try {
      const relFresco = await db.relevamientos.get(relActivo.id);
      if (!relFresco) return;

      const bien = await buscarBienLocal(textoQR);

      if (!bien) {
        setUltimoEscaneado({
          alerta:
            "⚠️ CÓDIGO INVÁLIDO: No se detectaron los 5 dígitos de inventario",
        });
        setPendienteAgregar(null);
        return;
      }

      const itemsActuales = relFresco.items || [];
      const yaExiste = itemsActuales.some(
        (i) =>
          String(i.inventario_nro) === String(bien.inventario_nro) &&
          (i.sufijo || "").toUpperCase() === (bien.sufijo || "").toUpperCase(),
      );

      if (yaExiste) {
        setUltimoEscaneado({
          ...bien,
          alerta: `¡ALERTA: EL BIEN ${bien.inventario_nro}${
            bien.sufijo || ""
          } YA FUE ESCANEADO EN ESTA SESIÓN!`,
        });
        setPendienteAgregar(null);
        return;
      }

      if (bien.origen === "NO_ENCONTRADO") {
        setUltimoEscaneado({
          ...bien,
          alerta: `⚠️ BIEN NO REGISTRADO EN LA BASE (${bien.inventario_nro}${
            bien.sufijo || ""
          })`,
        });
        setPendienteAgregar({
          inventario_nro: bien.inventario_nro,
          sufijo: bien.sufijo,
        });
        setDescripcionManual("");
        return;
      }

      await agregarItemARelevamiento(relFresco, bien);
      setUltimoEscaneado({ ...bien, alerta: null });
      setPendienteAgregar(null);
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
      descripcion:
        descripcionManual.trim() || "Bien sin registrar en base de datos",
      area: "SIN REGISTRAR",
      ubicacion: "",
      origen: "AGREGADO_MANUAL",
    };

    await agregarItemARelevamiento(relFresco, nuevoItem);
    setUltimoEscaneado({ ...nuevoItem, alerta: null });
    setPendienteAgregar(null);
    setDescripcionManual("");
  };

  const cancelarAltaManual = () => {
    setPendienteAgregar(null);
    setDescripcionManual("");
    setUltimoEscaneado(null);
  };

  const toggleSeleccion = (id) => {
    setSeleccionadosMail((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id],
    );
  };

  const handleExportar = async () => {
    const aEnviar = relevamientos.filter((r) =>
      seleccionadosMail.includes(r.id),
    );
    if (aEnviar.length === 0)
      return alert("Seleccioná al menos un relevamiento de la lista.");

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
      {/* ENCABEZADO INSTITUCIONAL FIJO */}
      <div className="institutional-header">
        <div className="institutional-logo">
          {/* Puedes reemplazar este texto por una etiqueta <img> con tu logo real */}
          🏛️
        </div>
        <div className="institutional-title">
          <h1>Relevamiento Patrimonial</h1>
          <p>División Inventario y Cargo</p>
        </div>
      </div>

      {/* PANEL DE CARGA CSV (Simplificado y limpio) */}
      <div className="card" style={{ marginBottom: "16px" }}>
        <input
          type="file"
          accept=".csv,text/csv"
          ref={fileInputRef}
          onChange={handleArchivoSeleccionado}
          style={{ display: "none" }}
        />
        <button
          onClick={handleBotonCargarClick}
          disabled={cargandoCSV}
          className="btn btn-primary btn-block"
        >
          <Upload size={18} />{" "}
          {cargandoCSV ? "Procesando..." : "Cargar Base de Datos (CSV)"}
        </button>
        {mensajeSync && (
          <p
            className="sync-message"
            style={{
              textAlign: "center",
              marginTop: "10px",
              color: "var(--color-success)",
              fontWeight: "600",
            }}
          >
            {mensajeSync}
          </p>
        )}
        <p
          style={{
            textAlign: "center",
            fontSize: "0.8rem",
            color: "var(--color-text-secondary)",
            marginTop: "8px",
          }}
        >
          Bienes en dispositivo: <strong>{totalBienesDB}</strong>
        </p>
      </div>

      {/* RESTO DE LA LÓGICA (Sin cambios funcionales, solo clases actualizadas) */}
      {relActivo ? (
        <div className="card">
          <div className="card-header-row">
            <h3 className="section-title">📂 {relActivo.titulo}</h3>
            <button onClick={cerrarRelevamiento} className="btn btn-danger">
              <Lock size={16} /> Cerrar
            </button>
          </div>

          <div className="rel-body">
            <div className="rel-controls">
              <div
                style={{ display: "flex", gap: "10px", marginBottom: "15px" }}
              >
                <button
                  onClick={() => setMostrarScanner(!mostrarScanner)}
                  className={`btn btn-block ${
                    mostrarScanner ? "btn-ghost" : "btn-success"
                  }`}
                >
                  <QrCode size={20} />{" "}
                  {mostrarScanner ? "Ocultar Cámara" : "Escanear Código QR"}
                </button>
              </div>

              {mostrarScanner && (
                <div className="scanner-frame">
                  <Scanner onScanSuccess={(txt) => procesarLectura(txt)} />
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (ingresoManual) {
                    procesarLectura(ingresoManual);
                    setIngresoManual("");
                  }
                }}
                className="input-row"
                style={{ marginBottom: 15 }}
              >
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

              {ultimoEscaneado && (
                <div
                  className={`feedback-box ${
                    ultimoEscaneado.alerta ? "error" : "ok"
                  }`}
                >
                  <span
                    className={`feedback-title ${
                      ultimoEscaneado.alerta ? "error" : "ok"
                    }`}
                  >
                    {ultimoEscaneado.alerta ||
                      "✓ Bien registrado correctamente"}
                  </span>
                  {ultimoEscaneado.inventario_nro && (
                    <>
                      <div className="feedback-item">
                        {ultimoEscaneado.inventario_nro}
                        {ultimoEscaneado.sufijo} - {ultimoEscaneado.descripcion}
                      </div>
                      <div className="feedback-meta">
                        Área: {ultimoEscaneado.area} | Ubicación:{" "}
                        {ultimoEscaneado.ubicacion || "N/A"}
                      </div>
                    </>
                  )}
                </div>
              )}

              {pendienteAgregar && (
                <div className="add-manual-panel">
                  <label className="label">
                    Descripción del bien {pendienteAgregar.inventario_nro}
                    {pendienteAgregar.sufijo}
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
                    <button
                      onClick={confirmarAltaManual}
                      className="btn btn-warning"
                      style={{ flex: 1 }}
                    >
                      <Plus size={16} /> Agregar
                    </button>
                    <button
                      onClick={cancelarAltaManual}
                      className="btn btn-ghost"
                      style={{ flex: 1 }}
                    >
                      <X size={16} /> Descartar
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="rel-items-panel">
              <h4 className="section-title" style={{ marginBottom: "10px" }}>
                Items relevados ({relActivo.items.length})
              </h4>
              <div className="item-list">
                {relActivo.items.length === 0 ? (
                  <div className="empty-state">
                    Aún no se escaneó ningún bien.
                  </div>
                ) : (
                  relActivo.items.map((item, idx) => (
                    <div key={idx} className="item-row">
                      <div>
                        <div className="item-main">
                          {item.inventario_nro}
                          {item.sufijo} - {item.descripcion}
                        </div>
                        <div className="item-meta">
                          Área: {item.area} | Ubicación:{" "}
                          {item.ubicacion || "N/A"}
                        </div>
                      </div>
                      {item.origen === "AGREGADO_MANUAL" && (
                        <span className="badge badge-manual">Manual</span>
                      )}
                    </div>
                  ))
                )}
              </div>

              <div
                style={{
                  marginTop: "20px",
                  paddingTop: "15px",
                  borderTop: "1px solid var(--color-border)",
                }}
              >
                <label className="label">
                  📝 Observaciones del relevamiento
                </label>
                <textarea
                  value={relActivo.observaciones || ""}
                  onChange={(e) => actualizarObservaciones(e.target.value)}
                  placeholder="Ej: Faltan 2 sillas, el escritorio tiene un rayón, etc."
                  rows={3}
                  className="input"
                  style={{ resize: "vertical", fontFamily: "inherit" }}
                />
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="view-inicio">
          <div className="card">
            <h3 className="section-title" style={{ marginBottom: 12 }}>
              Nuevo Relevamiento
            </h3>
            <form onSubmit={iniciarRelevamiento} className="input-row">
              <input
                type="text"
                placeholder="Ej: Oficina 101, Planta Baja..."
                value={nuevoTitulo}
                onChange={(e) => setNuevoTitulo(e.target.value)}
                className="input"
                required
              />
              <button type="submit" className="btn btn-success">
                <Plus size={18} /> Iniciar
              </button>
            </form>
          </div>

          <div className="card">
            <div className="card-header-row">
              <h3 className="section-title">Historial de Relevamientos</h3>
              {relevamientos.length > 0 && (
                <button
                  onClick={handleExportar}
                  disabled={exportando}
                  className="btn btn-info"
                >
                  <Share2 size={16} />{" "}
                  {exportando
                    ? "Preparando..."
                    : `Exportar (${seleccionadosMail.length})`}
                </button>
              )}
            </div>

            {relevamientos.length === 0 ? (
              <p className="empty-state">No hay relevamientos registrados.</p>
            ) : (
              relevamientos.map((r) => (
                <div key={r.id} className="rel-row">
                  <input
                    type="checkbox"
                    checked={seleccionadosMail.includes(r.id)}
                    onChange={() => toggleSeleccion(r.id)}
                    className="rel-checkbox"
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      className="rel-title"
                      style={{ wordBreak: "break-word" }}
                    >
                      {r.titulo}
                    </div>
                    <div className="rel-meta">
                      {r.items.length} bienes •{" "}
                      {new Date(r.fecha_inicio).toLocaleDateString()}
                      {r.estado === "CERRADO" && (
                        <span
                          style={{
                            color: "var(--color-success)",
                            fontWeight: "600",
                            marginLeft: "6px",
                          }}
                        >
                          • Cerrado
                        </span>
                      )}
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: "8px", flexShrink: 0 }}>
                    <button
                      onClick={() => reabrirRelevamiento(r)}
                      className="btn btn-warning"
                      title="Reabrir"
                      style={{ padding: "8px" }}
                    >
                      <Unlock size={16} />
                    </button>
                    <button
                      onClick={() => eliminarRelevamiento(r.id, r.titulo)}
                      className="btn btn-danger"
                      title="Eliminar permanentemente"
                      style={{ padding: "8px" }}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
