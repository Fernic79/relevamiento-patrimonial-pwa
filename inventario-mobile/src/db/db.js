import Dexie from "dexie";

export const db = new Dexie("InventarioPatrimonialDB");

// Versión 1: Esquema original
db.version(1).stores({
  catalogo_bienes: "++id, [inventario_nro+sufijo], inventario_nro, area",
  relevamientos: "id, titulo, estado, fecha_inicio",
});

// Versión 2: Agregamos el campo 'observaciones' y migramos los datos existentes
db.version(2)
  .stores({
    relevamientos: "id, titulo, estado, fecha_inicio, observaciones",
  })
  .upgrade((tx) => {
    return tx.relevamientos.toCollection().modify((rel) => {
      // Asignamos un string vacío a los relevamientos antiguos que no tienen este campo
      if (!rel.observaciones) {
        rel.observaciones = "";
      }
    });
  });
