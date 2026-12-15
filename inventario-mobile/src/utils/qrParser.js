/**
 * Extrae el número de inventario (5 dígitos) y el sufijo (letra opcional)
 * a partir del texto leído del QR o tipeado manualmente.
 *
 * Ejemplos de entrada:
 * - "impresora samsung m2020/od/oainventario314-17082R" -> { nro: 17082, sufijo: "R" }
 * - "impresora samsung m2020/od/oainventario314-17082"  -> { nro: 17082, sufijo: "" }
 * - "314-17082R"                                       -> { nro: 17082, sufijo: "R" }
 * - "17082"                                            -> { nro: 17082, sufijo: "" }
 */
export function parsearLecturaQR(textoQR) {
  if (!textoQR) return { nro: null, sufijo: '' };

  const texto = String(textoQR).trim();

  // Busca 5 dígitos continuos + 1 letra opcional inmediatamente después (ej: 17082R o 17082)
  // (?![0-9]) asegura que no sea parte de un número de 6 o más dígitos
  const patron = /(\d{5})([A-Za-z]?)(?![0-9])/;
  const coincidencia = texto.match(patron);

  if (coincidencia) {
    return {
      nro: parseInt(coincidencia[1], 10), // Convierte "17082" a número 17082
      sufijo: coincidencia[2] ? coincidencia[2].toUpperCase() : '' // Normaliza la letra a mayúscula
    };
  }

  // Si no coincide con el patrón exacto, intentamos limpiar si viene con formato directo
  return {
    nro: !isNaN(texto) ? parseInt(texto, 10) : null,
    sufijo: ''
  };
}