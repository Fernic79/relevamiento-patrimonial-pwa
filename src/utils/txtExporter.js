export function buildRelevamientoTxt(relevamiento, items) {
  const lines = [];
  const fechaCreacion = new Date(relevamiento.fechaCreacion).toLocaleString('es-AR');
  const estadoLabel = relevamiento.estado === 'cerrado' ? 'CERRADO' : 'ABIERTO';

  lines.push('====================================');
  lines.push(`AREA / LISTADO: ${relevamiento.area}`);
  lines.push(`FECHA: ${fechaCreacion}`);
  lines.push(`ESTADO: ${estadoLabel}`);
  lines.push(`TOTAL ITEMS: ${items.length}`);
  lines.push('====================================');
  lines.push('');

  if (items.length === 0) {
    lines.push('(Sin ítems registrados en este listado)');
    lines.push('');
  } else {
    items.forEach((item, index) => {
      const cargaManual = item.esManual ? 'SI' : 'NO';
      lines.push(`--- ITEM ${index + 1} ---`);
      lines.push(`inventario_nro: ${item.inventario_nro || '-'}`);
      lines.push(`sufijo: ${item.sufijo || '-'}`);
      lines.push(`descripcion: ${item.descripcion || '-'}`);
      lines.push(`area: ${item.area || '-'}`);
      lines.push(`ubicacion: ${item.ubicacion || '-'}`);
      lines.push(`carga manual: ${cargaManual}`);
      lines.push('');
    });
  }

  lines.push('====================================');
  lines.push('OBSERVACIONES:');
  lines.push(relevamiento.observaciones?.trim() || '(Sin observaciones)');
  lines.push('====================================');

  return lines.join('\n');
}

export async function shareOrDownloadTxt(relevamiento, items) {
  const content = buildRelevamientoTxt(relevamiento, items);
  const safeArea = relevamiento.area
    .toLowerCase()
    .replace(/[^a-z0-9]+/gi, '_')
    .replace(/^_|_$/g, '');
  const filename = `relevamiento_${safeArea || 'listado'}.txt`;
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const file = new File([blob], filename, { type: 'text/plain' });

  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    await navigator.share({
      title: `Relevamiento - ${relevamiento.area}`,
      text: `Listado de relevamiento: ${relevamiento.area}`,
      files: [file]
    });
    return 'shared';
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return 'downloaded';
}

export function buildMailtoLink(relevamiento, items) {
  const subject = encodeURIComponent(`Relevamiento Patrimonial - ${relevamiento.area}`);
  const summary = [
    `Area: ${relevamiento.area}`,
    `Fecha: ${new Date(relevamiento.fechaCreacion).toLocaleString('es-AR')}`,
    `Total de items: ${items.length}`,
    `Observaciones: ${relevamiento.observaciones?.trim() || 'Ninguna'}`,
    '',
    'Nota: Adjunte o pegue el archivo .txt exportado desde el listado.'
  ].join('\n');

  return `mailto:?subject=${subject}&body=${encodeURIComponent(summary)}`;
}