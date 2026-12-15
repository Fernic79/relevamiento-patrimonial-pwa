const DB_NAME = 'relevamiento_patrimonial_db';
const DB_VERSION = 1;

export const STORES = {
  CATALOGO: 'catalogo',
  RELEVAMIENTOS: 'relevamientos',
  ITEMS: 'items_escaneados'
};

let dbInstance = null;

export function openDb() {
  if (dbInstance) return Promise.resolve(dbInstance);

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;

      if (!db.objectStoreNames.contains(STORES.CATALOGO)) {
        const catalogoStore = db.createObjectStore(STORES.CATALOGO, {
          keyPath: 'codigoClave'
        });
        catalogoStore.createIndex('inventario_nro', 'inventario_nro', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORES.RELEVAMIENTOS)) {
        const relStore = db.createObjectStore(STORES.RELEVAMIENTOS, {
          keyPath: 'id'
        });
        relStore.createIndex('estado', 'estado', { unique: false });
        relStore.createIndex('fechaCreacion', 'fechaCreacion', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORES.ITEMS)) {
        const itemsStore = db.createObjectStore(STORES.ITEMS, {
          keyPath: 'id',
          autoIncrement: true
        });
        itemsStore.createIndex('relevamientoId', 'relevamientoId', { unique: false });
        itemsStore.createIndex('codigoNormalizado', 'codigoNormalizado', { unique: false });
      }
    };

    request.onsuccess = () => {
      dbInstance = request.result;
      resolve(dbInstance);
    };

    request.onerror = () => reject(request.error);
  });
}

export async function replaceCatalogo(rows) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES.CATALOGO, 'readwrite');
    const store = tx.objectStore(STORES.CATALOGO);

    store.clear();
    for (const row of rows) {
      store.put(row);
    }

    tx.oncomplete = () => resolve(rows.length);
    tx.onerror = () => reject(tx.error);
  });
}

export async function getCatalogoCount() {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES.CATALOGO, 'readonly');
    const req = tx.objectStore(STORES.CATALOGO).count();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function findInCatalogo(candidates) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES.CATALOGO, 'readonly');
    const store = tx.objectStore(STORES.CATALOGO);
    const index = store.index('inventario_nro');

    const tryCandidate = (idx) => {
      if (idx >= candidates.length) {
        resolve(null);
        return;
      }

      const candidate = candidates[idx];
      const directReq = store.get(candidate.clave);

      directReq.onsuccess = () => {
        if (directReq.result) {
          resolve(directReq.result);
          return;
        }

        if (candidate.soloNumero) {
          const numReq = index.get(candidate.soloNumero);
          numReq.onsuccess = () => {
            if (numReq.result) {
              resolve(numReq.result);
            } else {
              tryCandidate(idx + 1);
            }
          };
          numReq.onerror = () => tryCandidate(idx + 1);
        } else {
          tryCandidate(idx + 1);
        }
      };

      directReq.onerror = () => tryCandidate(idx + 1);
    };

    tryCandidate(0);
  });
}

export async function createRelevamiento(area) {
  const db = await openDb();
  const nuevo = {
    id: `rel_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    area: area.trim(),
    fechaCreacion: new Date().toISOString(),
    fechaCierre: null,
    estado: 'abierto',
    observaciones: ''
  };

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES.RELEVAMIENTOS, 'readwrite');
    tx.objectStore(STORES.RELEVAMIENTOS).put(nuevo);
    tx.oncomplete = () => resolve(nuevo);
    tx.onerror = () => reject(tx.error);
  });
}

export async function getAllRelevamientos() {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES.RELEVAMIENTOS, 'readonly');
    const req = tx.objectStore(STORES.RELEVAMIENTOS).getAll();
    req.onsuccess = () => {
      const list = req.result || [];
      list.sort((a, b) => b.fechaCreacion.localeCompare(a.fechaCreacion));
      resolve(list);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function updateRelevamiento(relevamiento) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES.RELEVAMIENTOS, 'readwrite');
    tx.objectStore(STORES.RELEVAMIENTOS).put(relevamiento);
    tx.oncomplete = () => resolve(relevamiento);
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteRelevamiento(relevamientoId) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORES.RELEVAMIENTOS, STORES.ITEMS], 'readwrite');
    tx.objectStore(STORES.RELEVAMIENTOS).delete(relevamientoId);

    const itemsStore = tx.objectStore(STORES.ITEMS);
    const index = itemsStore.index('relevamientoId');
    const range = IDBKeyRange.only(relevamientoId);
    const cursorReq = index.openCursor(range);

    cursorReq.onsuccess = (event) => {
      const cursor = event.target.result;
      if (cursor) {
        cursor.delete();
        cursor.continue();
      }
    };

    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}

export async function getItemsByRelevamiento(relevamientoId) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES.ITEMS, 'readonly');
    const index = tx.objectStore(STORES.ITEMS).index('relevamientoId');
    const req = index.getAll(IDBKeyRange.only(relevamientoId));
    req.onsuccess = () => {
      const items = req.result || [];
      items.sort((a, b) => a.id - b.id);
      resolve(items);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function addItemToRelevamiento(item) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES.ITEMS, 'readwrite');
    const req = tx.objectStore(STORES.ITEMS).add(item);
    req.onsuccess = () => resolve({ ...item, id: req.result });
    req.onerror = () => reject(req.error);
  });
}

export async function deleteItemFromRelevamiento(itemId) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES.ITEMS, 'readwrite');
    tx.objectStore(STORES.ITEMS).delete(itemId);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(req.error);
  });
}