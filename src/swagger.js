const swaggerSpec = {
  openapi: '3.0.0',
  info: {
    title: 'PlantaFlow API',
    version: '1.0.0',
    description: 'API REST de PlantaFlow para gestión en tiempo real de recepciones, pautas, producción, trazabilidad, cámaras de frío y despachos.',
  },
  servers: [
    { url: '/', description: 'Servidor actual (Cloud Shell / Cloud Run)' },
  ],
  tags: [
    { name: 'Sistema', description: 'Estado del servicio y base de datos' },
    { name: 'Recepciones', description: 'Ingreso de materias primas por folio' },
    { name: 'Pautas', description: 'Pautas y órdenes de proceso' },
    { name: 'Producción', description: 'Registro y anulación de lotes de producción' },
    { name: 'Trazabilidad', description: 'Seguimiento completo por código/lote' },
    { name: 'Cámaras', description: 'Inventario, posiciones y movimientos en cámaras de frío' },
    { name: 'Despachos', description: 'Disponibilidad y registro de despachos comerciales' },
  ],
  paths: {
    '/health': {
      get: {
        tags: ['Sistema'],
        summary: 'Verifica estado de la API y conexión a PostgreSQL',
        responses: { 200: { description: 'Servicio y base de datos operativos' }, 500: { description: 'Error de conexión a DB' } },
      },
    },
    '/api/recepciones': {
      get: { tags: ['Recepciones'], summary: 'Lista todas las recepciones', responses: { 200: { description: 'Lista de recepciones' } } },
      post: { tags: ['Recepciones'], summary: 'Registra una nueva recepción de materia prima', responses: { 201: { description: 'Recepción creada' } } },
    },
    '/api/recepciones/{folio}': {
      get: {
        tags: ['Recepciones'],
        summary: 'Obtiene una recepción por folio',
        parameters: [{ name: 'folio', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Detalle de recepción' } },
      },
      patch: {
        tags: ['Recepciones'],
        summary: 'Actualiza una recepción por folio',
        parameters: [{ name: 'folio', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Recepción actualizada' } },
      },
    },
    '/api/pautas': {
      get: { tags: ['Pautas'], summary: 'Lista todas las pautas', responses: { 200: { description: 'Lista de pautas' } } },
      post: { tags: ['Pautas'], summary: 'Crea una nueva pauta', responses: { 201: { description: 'Pauta creada' } } },
    },
    '/api/pautas/{id}': {
      patch: {
        tags: ['Pautas'],
        summary: 'Actualiza una pauta por ID',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Pauta actualizada' } },
      },
    },
    '/api/produccion': {
      get: { tags: ['Producción'], summary: 'Lista registros de producción', responses: { 200: { description: 'Lista de producción' } } },
      post: { tags: ['Producción'], summary: 'Registra nueva producción', responses: { 201: { description: 'Producción registrada' } } },
    },
    '/api/produccion/{id}/anular': {
      patch: {
        tags: ['Producción'],
        summary: 'Anula un registro de producción por ID',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Producción anulada' } },
      },
    },
    '/api/trazabilidad': {
      get: { tags: ['Trazabilidad'], summary: 'Lista trazabilidad general', responses: { 200: { description: 'Listado de trazabilidad' } } },
    },
    '/api/trazabilidad/{codigo}': {
      get: {
        tags: ['Trazabilidad'],
        summary: 'Consulta trazabilidad por código',
        parameters: [{ name: 'codigo', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Detalle de trazabilidad' } },
      },
    },
    '/api/camaras': {
      get: { tags: ['Cámaras'], summary: 'Lista cámaras configuradas', responses: { 200: { description: 'Lista de cámaras' } } },
    },
    '/api/camaras/inventario': {
      get: { tags: ['Cámaras'], summary: 'Obtiene inventario actual en cámaras', responses: { 200: { description: 'Inventario en cámaras' } } },
    },
    '/api/camaras/{codigo}/posiciones': {
      get: {
        tags: ['Cámaras'],
        summary: 'Obtiene posiciones de una cámara por código',
        parameters: [{ name: 'codigo', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Posiciones de la cámara' } },
      },
    },
    '/api/camaras/mover': {
      post: { tags: ['Cámaras'], summary: 'Registra un movimiento de pallet/producto entre posiciones', responses: { 200: { description: 'Movimiento realizado' } } },
    },
    '/api/camaras/pendientes': {
      get: { tags: ['Cámaras'], summary: 'Lista movimientos o ubicaciones pendientes', responses: { 200: { description: 'Pendientes en cámara' } } },
    },
    '/api/camaras/folio': {
      patch: { tags: ['Cámaras'], summary: 'Actualiza folio en cámara', responses: { 200: { description: 'Folio actualizado' } } },
    },
    '/api/despachos': {
      get: { tags: ['Despachos'], summary: 'Lista todos los despachos', responses: { 200: { description: 'Lista de despachos' } } },
      post: { tags: ['Despachos'], summary: 'Registra un nuevo despacho', responses: { 201: { description: 'Despacho creado' } } },
    },
    '/api/despachos/disponibles': {
      get: { tags: ['Despachos'], summary: 'Lista stock disponible para despacho', responses: { 200: { description: 'Stock disponible' } } },
    },
    '/api/despachos/{id}/detalle': {
      get: {
        tags: ['Despachos'],
        summary: 'Obtiene el detalle de un despacho por ID',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Detalle del despacho' } },
      },
    },
  },
};

module.exports = swaggerSpec;
