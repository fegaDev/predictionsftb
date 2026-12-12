export function notFoundHandler(req, res) {
  res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: `Ruta no encontrada: ${req.method} ${req.originalUrl}`,
    },
  });
}

// Express reconoce el manejador de errores por su aridad (4 argumentos).
export function errorHandler(err, req, res, next) {
  const status = Number.isInteger(err.statusCode) ? err.statusCode : 500;
  const code = err.code ?? 'INTERNAL_ERROR';

  if (status >= 500) {
    console.error(err);
  }

  res.status(status).json({
    error: {
      code,
      message: status >= 500 ? 'Error interno del servidor' : err.message,
    },
  });
}
