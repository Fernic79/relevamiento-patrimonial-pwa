import { db } from "../db/db";
import { parsearLecturaQR } from "../utils/qrParser";

// 1. Parsea el texto del QR (usa el parser único de utils/qrParser.js)
export function parsearCodigoQR(textoQR) {
  const { nro, sufijo } = parsearLecturaQR(textoQR);
  if (nro === null) return null;
  return { inventario_nro: nro, sufijo };
}

// 2. Busca un bien en la IndexedDB del celu
export async function buscarBienLocal(textoQR) {
  const parsed = parsearCodigoQR(textoQR);
  if (!parsed) return null;

  try {
    const bien = await db.catalogo_bienes
      .where("[inventario_nro+sufijo]")
      .equals([parsed.inventario_nro, parsed.sufijo])
      .first();

    if (bien) {
      return { ...bien, origen: "ENCONTRADO" };
    } else {
      return {
        inventario_nro: parsed.inventario_nro,
        sufijo: parsed.sufijo,
        descripcion: "¡NO REGISTRADO EN BASE DE DATOS!",
        area: "DESCONOCIDO",
        origen: "NO_ENCONTRADO",
      };
    }
  } catch (error) {
    console.error("Error al buscar en Dexie:", error);
    return null;
  }
}

// 3. PROCESAMIENTO MANUAL DE ARCHIVO CSV DESDE EL CELULAR
export async function procesarCSVManual(archivoCSV) {
  return new Promise((resolve, reject) => {
    if (!archivoCSV) {
      return reject(new Error("No se seleccionó ningún archivo."));
    }

    const reader = new FileReader();

    reader.onload = async (e) => {
      try {
        const textoCSV = e.target.result;

        if (!textoCSV || textoCSV.trim().length === 0) {
          throw new Error("El archivo CSV seleccionado está vacío.");
        }

        const lineas = textoCSV.replace(/\r/g, "").split("\n");

        if (lineas.length < 2) {
          throw new Error("El archivo no contiene suficientes filas.");
        }

        const separador = lineas[0].includes(";") ? ";" : ",";
        const bienesParaInsertar = [];

        for (let i = 1; i < lineas.length; i++) {
          const linea = lineas[i].trim();
          if (!linea) continue;

          const cols = linea.split(separador);
          const nroRaw = cols[0] ? cols[0].replace(/"/g, "").trim() : "";
          const nroInv = parseInt(nroRaw, 10);

          if (isNaN(nroInv)) continue;

          bienesParaInsertar.push({
            inventario_nro: nroInv,
            sufijo: cols[1]
              ? cols[1].replace(/"/g, "").trim().toUpperCase()
              : "",
            descripcion: cols[3] ? cols[3].replace(/"/g, "").trim() : "",
            area: cols[5] ? cols[5].replace(/"/g, "").trim() : "",
            ubicacion: cols[7] ? cols[7].replace(/"/g, "").trim() : "",
          });
        }

        if (bienesParaInsertar.length === 0) {
          throw new Error(
            "No se encontraron registros de bienes válidos en el CSV.",
          );
        }

        await db.transaction("rw", db.catalogo_bienes, async () => {
          await db.catalogo_bienes.clear();
          await db.catalogo_bienes.bulkAdd(bienesParaInsertar);
        });

        resolve({ ok: true, total: bienesParaInsertar.length });
      } catch (err) {
        reject(err);
      }
    };

    reader.onerror = () =>
      reject(new Error("Error al leer el archivo en el dispositivo."));
    reader.readAsText(archivoCSV, "UTF-8");
  });
}

/**
 * Función auxiliar para dividir un texto largo en un array de líneas con ancho máximo fijo
 */
function dividirTextoEnLineas(texto, maxLongitud) {
  if (!texto) return [""];
  const palabras = texto.toString().trim().split(/\s+/);
  const lineas = [];
  let lineaActual = "";

  palabras.forEach((palabra) => {
    if (
      (lineaActual + (lineaActual ? " " : "") + palabra).length <= maxLongitud
    ) {
      lineaActual += (lineaActual ? " " : "") + palabra;
    } else {
      if (lineaActual) lineas.push(lineaActual);
      lineaActual =
        palabra.length > maxLongitud
          ? palabra.substring(0, maxLongitud)
          : palabra;
    }
  });

  if (lineaActual) lineas.push(lineaActual);
  return lineas.length > 0 ? lineas : [""];
}

// 4. Genera el texto plano del reporte optimizado para hoja A4 (Ancho 70 caracteres)
function generarTextoReporte(relevamientosSeleccionados) {
  const SEPARADOR_PRINCIPAL =
    "======================================================================\n";
  const SEPARADOR_SECUNDARIO =
    "----------------------------------------------------------------------\n";

  let txt = SEPARADOR_PRINCIPAL;
  txt +=
    "                 REPORTE DE RELEVAMIENTO PATRIMONIAL                  \n";
  txt += SEPARADOR_PRINCIPAL + "\n";

  const W_NRO = 9;
  const W_DESC = 22;
  const W_AREA = 18;
  const W_UBI = 15;

  relevamientosSeleccionados.forEach((r, idx) => {
    txt += `RELEVO #${idx + 1}: ${r.titulo.toUpperCase()}\n`;
    txt += `FECHA: ${new Date(r.fecha_inicio).toLocaleString()}\n`;
    txt += `CANTIDAD DE BIENES: ${r.items.length}\n`;
    txt += SEPARADOR_SECUNDARIO;
    txt +=
      "N° INV.   | DESCRIPCIÓN            | ÁREA               | UBICACIÓN      \n";
    txt += SEPARADOR_SECUNDARIO;

    r.items.forEach((item) => {
      const nroStr = `${item.inventario_nro}${item.sufijo || ""}`;
      const lineasDesc = dividirTextoEnLineas(
        item.descripcion || "SIN DESCRIPCIÓN",
        W_DESC,
      );
      const lineasArea = dividirTextoEnLineas(
        item.area || "DESCONOCIDO",
        W_AREA,
      );
      const lineasUbi = dividirTextoEnLineas(item.ubicacion || "N/A", W_UBI);
      const maxFilas = Math.max(
        lineasDesc.length,
        lineasArea.length,
        lineasUbi.length,
      );

      for (let i = 0; i < maxFilas; i++) {
        const colNro = (i === 0 ? nroStr : "").padEnd(W_NRO, " ");
        const colDesc = (lineasDesc[i] || "").padEnd(W_DESC, " ");
        const colArea = (lineasArea[i] || "").padEnd(W_AREA, " ");
        const colUbi = (lineasUbi[i] || "").padEnd(W_UBI, " ");
        txt += `${colNro} | ${colDesc} | ${colArea} | ${colUbi}\n`;
      }
      txt += SEPARADOR_SECUNDARIO;
    });

    // NUEVA FUNCIONALIDAD 2: Agregar observaciones al final de cada relevamiento
    if (r.observaciones && r.observaciones.trim() !== "") {
      txt += "OBSERVACIONES DEL RELEVAMIENTO:\n";
      // Dividimos el texto de observaciones para que no supere el ancho de 68 caracteres
      const lineasObs = dividirTextoEnLineas(r.observaciones, 66);
      lineasObs.forEach((linea) => {
        txt += `  > ${linea}\n`;
      });
      txt += SEPARADOR_SECUNDARIO;
    }

    txt += "\n";
  });

  return txt;
}

// 5. Exporta el reporte enviando el correo mediante el cliente nativo (mailto:)
export function exportarReporte(relevamientosSeleccionados) {
  try {
    const cuerpoTexto = generarTextoReporte(relevamientosSeleccionados);
    const asunto = encodeURIComponent("Reporte de Relevamiento Patrimonial");
    const cuerpo = encodeURIComponent(cuerpoTexto);

    // Abre la app de correo por defecto del dispositivo
    window.location.href = `mailto:?subject=${asunto}&body=${cuerpo}`;

    return { ok: true, metodo: "email" };
  } catch (error) {
    console.error("Error al abrir cliente de correo:", error);
    throw new Error("No se pudo abrir la aplicación de correo.");
  }
}
