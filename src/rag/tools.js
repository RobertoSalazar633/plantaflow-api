const pool = require('../db');

async function obtenerContextoOperativo(pregunta) {
  const q = (pregunta || '').toLowerCase();
  const fragmentosVivos = [];

  const pideProduccion = /producc|produc|program|pauta|planific|orden|lote|marinado|ayer|hoy|semana|mes|diciembre|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|\b\d{1,2}\b|resumen/.test(q);
  const pideDespacho = /despach|env[ií]|entreg|cliente|gu[ií]a|venta|ayer|hoy|semana|mes|resumen/.test(q);
  const pideInventario = /inventario|stock|c[aá]mara|kilo|pallet|disponible|bodega|fr[ií]o|saldo|hay/.test(q);

  const hoyChile = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Santiago' });
  const ayerDate = new Date(Date.now() - 86400000);
  const ayerChile = ayerDate.toLocaleDateString('en-CA', { timeZone: 'America/Santiago' });

  if (pideProduccion) {
    try {
      const res = await pool.query(`
        SELECT *
        FROM ordenes_produccion
        ORDER BY fecha DESC, id DESC
        LIMIT 15
      `);
      const resumen = res.rows.length
        ? res.rows.map((r) => JSON.stringify(r)).join('\n')
        : 'No existen registros en ordenes_produccion.';

      fragmentosVivos.push({
        id: -1,
        titulo: 'Datos en Vivo: Órdenes de Producción',
        categoria: 'PRODUCCION',
        fuente: `PostgreSQL en vivo (Hoy: ${hoyChile} | Ayer: ${ayerChile})`,
        score_hibrido: '1.0000',
        contenido: `Fecha actual en planta (Chile): ${hoyChile}. Fecha de ayer: ${ayerChile}.\nÚltimas ${res.rows.length} órdenes de producción registradas:\n${resumen}`,
      });
    } catch (err) {
      console.error('Error consultando ordenes_produccion para IA:', err.message);
    }
  }


  if (pideProduccion) {
    try {
      const resPautas = await pool.query(`
        SELECT *
        FROM pautas_programadas
        ORDER BY fecha_produccion DESC, id DESC
        LIMIT 20
      `);
      const resumenPautas = resPautas.rows.length
        ? resPautas.rows.map((r) => JSON.stringify(r)).join('\n')
        : 'No existen registros en pautas_programadas.';

      fragmentosVivos.push({
        id: -4,
        titulo: 'Datos en Vivo: Pautas Programadas',
        categoria: 'PAUTAS',
        fuente: `PostgreSQL en vivo (Hoy: ${hoyChile} | Ayer: ${ayerChile})`,
        score_hibrido: '1.0000',
        contenido: `Fecha actual en planta (Chile): ${hoyChile}. Últimas ${resPautas.rows.length} pautas programadas:\n${resumenPautas}`,
      });
    } catch (err) {
      console.error('Error consultando pautas_programadas para IA:', err.message);
    }
  }

  if (pideDespacho) {
    try {
      const res = await pool.query(`
        SELECT
          d.*,
          COUNT(dd.id)::int AS total_pallets,
          COALESCE(SUM(dd.cajas), 0)::int AS total_cajas,
          COALESCE(SUM(dd.kilos_despachados), 0)::numeric(10,2) AS total_kilos
        FROM despachos d
        LEFT JOIN despachos_detalle dd ON dd.despacho_id = d.id
        GROUP BY d.id
        ORDER BY d.fecha_despacho DESC
        LIMIT 15
      `);
      const resumen = res.rows.length
        ? res.rows.map((r) => JSON.stringify(r)).join('\n')
        : 'No existen registros en despachos.';

      fragmentosVivos.push({
        id: -2,
        titulo: 'Datos en Vivo: Despachos Registrados',
        categoria: 'DESPACHO',
        fuente: `PostgreSQL en vivo (Hoy: ${hoyChile} | Ayer: ${ayerChile})`,
        score_hibrido: '1.0000',
        contenido: `Fecha actual en planta (Chile): ${hoyChile}. Fecha de ayer: ${ayerChile}.\nÚltimos ${res.rows.length} despachos registrados:\n${resumen}`,
      });
    } catch (err) {
      console.error('Error consultando despachos para IA:', err.message);
    }
  }

  if (pideInventario) {
    try {
      const res = await pool.query(`
        SELECT *
        FROM v_inventario_camaras
        WHERE COALESCE(estado_operativo, '') <> 'DESPACHADO'
        LIMIT 25
      `);
      const resumen = res.rows.length
        ? res.rows.map((r) => JSON.stringify(r)).join('\n')
        : 'No hay stock activo en v_inventario_camaras.';

      fragmentosVivos.push({
        id: -3,
        titulo: 'Datos en Vivo: Inventario en Cámaras',
        categoria: 'INVENTARIO',
        fuente: `PostgreSQL en vivo (${hoyChile})`,
        score_hibrido: '1.0000',
        contenido: `Stock activo en cámaras de frío (primeros ${res.rows.length} registros):\n${resumen}`,
      });
    } catch (err) {
      console.error('Error consultando v_inventario_camaras para IA:', err.message);
    }
  }

  return fragmentosVivos;
}

module.exports = { obtenerContextoOperativo };
