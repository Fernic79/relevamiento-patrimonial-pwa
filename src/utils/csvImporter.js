import Papa from 'papaparse';
import { buildCatalogKey } from './codeNormalizer';

export function parseCatalogCsv(file) {
  return new Promise((resolve, reject) => {
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (header) => header.trim().toLowerCase(),
      complete: (results) => {
        if (!results.data || results.data.length === 0) {
          reject(new Error('El archivo CSV está vacío o no tiene filas válidas.'));
          return;
        }

        const firstRow = results.data[0];
        if (!('inventario_nro' in firstRow)) {
          reject(
            new Error('No se encontró la columna obligatoria "inventario_nro" en el CSV.')
          );
          return;
        }

        const parsedRows = [];
        for (const rawRow of results.data) {
          const inventarioNro = String(rawRow.inventario_nro || '').trim();
          const sufijo = String(rawRow.sufijo || '').trim();
          const codigoClave = buildCatalogKey(inventarioNro, sufijo);

          if (!codigoClave) continue;

          parsedRows.push({
            codigoClave,
            inventario_nro: inventarioNro,
            sufijo,
            partida: String(rawRow.partida || '').trim(),
            descripcion: String(rawRow.descripcion || '').trim(),
            importe: String(rawRow.importe || '').trim(),
            area: String(rawRow.area || '').trim(),
            observaciones: String(rawRow.observaciones || '').trim(),
            ubicacion: String(rawRow.ubicacion || '').trim(),
            clasificacion: String(rawRow.clasificacion || '').trim(),
            acto_adm: String(rawRow.acto_adm || '').trim(),
            orden_compra: String(rawRow.orden_compra || '').trim(),
            expediente: String(rawRow.expediente || '').trim(),
            proveedor: String(rawRow.proveedor || '').trim(),
            anio_adq: String(rawRow.anio_adq || '').trim(),
            estado: String(rawRow.estado || '').trim()
          });
        }

        if (parsedRows.length === 0) {
          reject(new Error('No se encontraron registros válidos con "inventario_nro".'));
          return;
        }

        resolve(parsedRows);
      },
      error: (err) => reject(err)
    });
  });
}