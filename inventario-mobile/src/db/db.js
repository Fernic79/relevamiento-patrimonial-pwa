import Dexie from 'dexie';

export const db = new Dexie('InventarioPatrimonialDB');

// Definimos esquema de las dos tablas locales
db.version(1).stores({
  // Se busca por inventario_nro y sufijo juntos o por separado
  catalogo_bienes: '++id, [inventario_nro+sufijo], inventario_nro, area',
  
  // Relevamientos del día
  relevamientos: 'id, titulo, estado, fecha_inicio'
});