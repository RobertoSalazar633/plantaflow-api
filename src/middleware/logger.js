function logJson(severity, message, extra = {}) {
  const entry = {
    severity,
    timestamp: new Date().toISOString(),
    service: 'plantaflow-api',
    message,
    ...extra,
  };
  const line = JSON.stringify(entry);
  if (severity === 'ERROR') {
    console.error(line);
  } else {
    console.log(line);
  }
}

function requestLogger(req, res, next) {
  const start = Date.now();
  res.on('finish', () => {
    if (process.env.NODE_ENV === 'test') return;
    const duration_ms = Date.now() - start;
    const severity = res.statusCode >= 500 ? 'ERROR' : res.statusCode >= 400 ? 'WARNING' : 'INFO';
    logJson(severity, `${req.method} ${req.originalUrl}`, {
      httpRequest: {
        requestMethod: req.method,
        requestUrl: req.originalUrl,
        status: res.statusCode,
        latency_ms: duration_ms,
      },
      user: req.user ? { id: req.user.sub, rol: req.user.rol } : undefined,
    });
  });
  next();
}

function notFoundHandler(req, res) {
  return res.status(404).json({
    error: 'Ruta no encontrada',
    path: req.originalUrl,
  });
}

function errorHandler(err, req, res, _next) {
  const status = err.status || 500;
  logJson('ERROR', err.message || 'Error interno del servidor', {
    path: req.originalUrl,
    method: req.method,
    status,
    stack: process.env.NODE_ENV === 'production' ? undefined : err.stack,
  });
  return res.status(status).json({
    error: status >= 500 ? 'Error interno del servidor' : err.message,
  });
}

module.exports = { logJson, requestLogger, notFoundHandler, errorHandler };
