import { useEffect, useRef, useState } from 'react';
import {
  addItemToRelevamiento,
  createRelevamiento,
  deleteItemFromRelevamiento,
  deleteRelevamiento,
  findInCatalogo,
  getAllRelevamientos,
  getCatalogoCount,
  getItemsByRelevamiento,
  openDb,
  replaceCatalogo,
  updateRelevamiento
} from './db/indexedDb';
import { parseCatalogCsv } from './utils/csvImporter';
import { buildCatalogKey, buildLookupCandidates } from './utils/codeNormalizer';
import RelevamientosList from './components/RelevamientosList';
import RelevamientoDetail from './components/RelevamientoDetail';
import CameraScannerModal from './components/CameraScannerModal';
import ManualItemModal from './components/ManualItemModal';

export default function App() {
  const csvInputRef = useRef(null);

  const [catalogoCount, setCatalogoCount] = useState(0);
  const [csvStatus, setCsvStatus] = useState('Cargando base local...');
  const [areaInput, setAreaInput] = useState('');

  const [relevamientos, setRelevamientos] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [items, setItems] = useState([]);

  const [scannerOpen, setScannerOpen] = useState(false);
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [manualInitialCode, setManualInitialCode] = useState('');
  const [feedbackMsg, setFeedbackMsg] = useState(null);

  const selectedRelevamiento =
    relevamientos.find((r) => r.id === selectedId) || null;

  const refreshRelevamientos = async (preferredId = null) => {
    const list = await getAllRelevamientos();
    setRelevamientos(list);

    if (preferredId) {
      setSelectedId(preferredId);
    } else if (!selectedId && list.length > 0) {
      setSelectedId(list[0].id);
    } else if (selectedId && !list.some((r) => r.id === selectedId)) {
      setSelectedId(list[0]?.id || null);
    }
  };

  const refreshItems = async (relId) => {
    if (!relId) {
      setItems([]);
      return;
    }
    const loaded = await getItemsByRelevamiento(relId);
    setItems(loaded);
  };

  useEffect(() => {
    (async () => {
      try {
        await openDb();
        const count = await getCatalogoCount();
        setCatalogoCount(count);
        setCsvStatus(
          count > 0
            ? `Base CSV local lista (${count.toLocaleString('es-AR')} registros)`
            : 'Sin base CSV cargada todavía'
        );
        await refreshRelevamientos();
      } catch {
        setCsvStatus('Error al inicializar la base local');
      }
    })();
  }, []);

  useEffect(() => {
    refreshItems(selectedId);
    setFeedbackMsg(null);
  }, [selectedId]);

  const handleCsvFileChange = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setCsvStatus('Importando archivo CSV...');
    try {
      const rows = await parseCatalogCsv(file);
      const savedCount = await replaceCatalogo(rows);
      setCatalogoCount(savedCount);
      setCsvStatus(
        `Base CSV actualizada (${savedCount.toLocaleString('es-AR')} registros)`
      );
      setFeedbackMsg({
        type: 'success',
        text: `CSV cargado correctamente: ${savedCount.toLocaleString('es-AR')} bienes disponibles para consulta.`
      });
    } catch (err) {
      setCsvStatus('Error al cargar el CSV');
      setFeedbackMsg({
        type: 'error',
        text: err?.message || 'No se pudo leer el archivo CSV.'
      });
    } finally {
      event.target.value = '';
    }
  };

  const handleCreateArea = async (e) => {
    e.preventDefault();
    const trimmed = areaInput.trim();
    if (!trimmed) {
      setFeedbackMsg({
        type: 'error',
        text: 'Ingresá el nombre del área antes de tocar Crear.'
      });
      return;
    }

    const created = await createRelevamiento(trimmed);
    setAreaInput('');
    await refreshRelevamientos(created.id);
    setFeedbackMsg({
      type: 'success',
      text: `Área "${created.area}" creada. Ya podés escanear o cargar ítems.`
    });
  };

  const checkDuplicateInCurrentList = (codigoClave) => {
    return items.some(
      (it) => buildCatalogKey(it.inventario_nro, it.sufijo) === codigoClave
    );
  };

  const handleCodeDetected = async (rawCode) => {
    setScannerOpen(false);
    if (!selectedRelevamiento || selectedRelevamiento.estado === 'cerrado') {
      return;
    }

    const candidates = buildLookupCandidates(rawCode);
    if (candidates.length === 0) {
      setFeedbackMsg({
        type: 'error',
        text: 'No se pudo interpretar el código leído.'
      });
      return;
    }

    const match = await findInCatalogo(candidates);

    if (match) {
      const claveEncontrada = buildCatalogKey(match.inventario_nro, match.sufijo);

      if (checkDuplicateInCurrentList(claveEncontrada)) {
        setFeedbackMsg({
          type: 'warning',
          text: `Código repetido: ${claveEncontrada} ya figura en el listado de "${selectedRelevamiento.area}".`
        });
        return;
      }

      const nuevoItem = {
        relevamientoId: selectedRelevamiento.id,
        codigoNormalizado: claveEncontrada,
        inventario_nro: match.inventario_nro,
        sufijo: match.sufijo,
        descripcion: match.descripcion,
        area: match.area,
        ubicacion: match.ubicacion,
        esManual: false,
        timestamp: new Date().toISOString()
      };

      await addItemToRelevamiento(nuevoItem);
      await refreshItems(selectedRelevamiento.id);
      setFeedbackMsg({
        type: 'success',
        text: `Agregado: ${claveEncontrada} - ${match.descripcion || 'Sin descripción'}`
      });
    } else {
      setManualInitialCode(rawCode);
      setManualModalOpen(true);
    }
  };

  const handleSaveManualItem = async (manualData) => {
    if (!selectedRelevamiento || selectedRelevamiento.estado === 'cerrado') {
      return;
    }

    const claveManual = buildCatalogKey(
      manualData.inventario_nro,
      manualData.sufijo
    );

    if (checkDuplicateInCurrentList(claveManual)) {
      setManualModalOpen(false);
      setFeedbackMsg({
        type: 'warning',
        text: `Código repetido: ${claveManual} ya está cargado en este listado.`
      });
      return;
    }

    const nuevoItem = {
      relevamientoId: selectedRelevamiento.id,
      codigoNormalizado: claveManual,
      inventario_nro: manualData.inventario_nro,
      sufijo: manualData.sufijo,
      descripcion: manualData.descripcion,
      area: manualData.area,
      ubicacion: manualData.ubicacion,
      esManual: true,
      timestamp: new Date().toISOString()
    };

    await addItemToRelevamiento(nuevoItem);
    await refreshItems(selectedRelevamiento.id);
    setManualModalOpen(false);
    setFeedbackMsg({
      type: 'info',
      text: `Cargado manualmente en listado: ${claveManual} (el CSV no fue modificado).`
    });
  };

  const handleDeleteItem = async (itemId) => {
    if (!selectedRelevamiento || selectedRelevamiento.estado === 'cerrado') return;
    await deleteItemFromRelevamiento(itemId);
    await refreshItems(selectedRelevamiento.id);
  };

  const handleCloseRelevamiento = async (rel) => {
    const updated = {
      ...rel,
      estado: 'cerrado',
      fechaCierre: new Date().toISOString()
    };
    await updateRelevamiento(updated);
    await refreshRelevamientos(rel.id);
    setFeedbackMsg({
      type: 'info',
      text: `Listado "${rel.area}" cerrado.`
    });
  };

  const handleReopenRelevamiento = async (rel) => {
    const updated = {
      ...rel,
      estado: 'abierto',
      fechaCierre: null
    };
    await updateRelevamiento(updated);
    await refreshRelevamientos(rel.id);
    setFeedbackMsg({
      type: 'info',
      text: `Listado "${rel.area}" reabierto para continuar cargando.`
    });
  };

  const handleDeleteRelevamiento = async (relId) => {
    await deleteRelevamiento(relId);
    await refreshRelevamientos();
    setFeedbackMsg({
      type: 'info',
      text: 'Listado eliminado junto con sus ítems locales.'
    });
  };

  const handleSaveObservaciones = async (rel, texto) => {
    const updated = {
      ...rel,
      observaciones: texto
    };
    await updateRelevamiento(updated);
    setRelevamientos((prev) =>
      prev.map((item) => (item.id === rel.id ? updated : item))
    );
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand-block">
          <span className="brand-tag">Modo Offline · PWA</span>
          <h1 className="app-title">Relevamiento Patrimonial</h1>
          <p className="csv-status-line">{csvStatus}</p>
        </div>

        <button
          type="button"
          className="btn-outline btn-compact"
          onClick={() => csvInputRef.current?.click()}
        >
          {catalogoCount > 0 ? 'Actualizar CSV' : 'Cargar CSV'}
        </button>

        <input
          ref={csvInputRef}
          type="file"
          accept=".csv,text/csv"
          className="sr-only"
          onChange={handleCsvFileChange}
        />
      </header>

      <main className="main-container">
        <form className="create-area-card" onSubmit={handleCreateArea}>
          <label htmlFor="area-name-input" className="field-label">
            Área donde se realizará el escaneo
          </label>
          <div className="create-area-row">
            <input
              id="area-name-input"
              type="text"
              value={areaInput}
              onChange={(e) => setAreaInput(e.target.value)}
              placeholder="Ej. Subdirección Auditoría / Piso 3"
            />
            <button type="submit" className="btn-primary">
              Crear
            </button>
          </div>
        </form>

        <section className="section-block">
          <div className="section-heading">
            <h2>Listados de áreas</h2>
            <span>{relevamientos.length}</span>
          </div>
          <RelevamientosList
            relevamientos={relevamientos}
            activeId={selectedId}
            onSelectRelevamiento={(id) => setSelectedId(id)}
            onReopenRelevamiento={handleReopenRelevamiento}
            onDeleteRelevamiento={handleDeleteRelevamiento}
          />
        </section>

        <RelevamientoDetail
          relevamiento={selectedRelevamiento}
          items={items}
          feedbackMsg={feedbackMsg}
          onOpenScanner={() => setScannerOpen(true)}
          onOpenManualModal={(code) => {
            setManualInitialCode(code);
            setManualModalOpen(true);
          }}
          onDeleteItem={handleDeleteItem}
          onCloseRelevamiento={handleCloseRelevamiento}
          onReopenRelevamiento={handleReopenRelevamiento}
          onSaveObservaciones={handleSaveObservaciones}
        />
      </main>

      {scannerOpen && selectedRelevamiento && (
        <CameraScannerModal
          area={selectedRelevamiento.area}
          onClose={() => setScannerOpen(false)}
          onCodeDetected={handleCodeDetected}
          onRequestManual={(code) => {
            setScannerOpen(false);
            setManualInitialCode(code);
            setManualModalOpen(true);
          }}
        />
      )}

      {manualModalOpen && selectedRelevamiento && (
        <ManualItemModal
          initialCode={manualInitialCode}
          defaultArea={selectedRelevamiento.area}
          onCancel={() => setManualModalOpen(false)}
          onSaveManualItem={handleSaveManualItem}
        />
      )}
    </div>
  );
}