/**
 * CORS mínimo con lista blanca explícita. Se implementa aquí para no añadir
 * una dependencia extra; solo permite el origen configurado.
 */
export function corsMiddleware(allowedOrigin) {
  return (req, res, next) => {
    const origin = req.headers.origin;

    if (origin && (allowedOrigin === '*' || origin === allowedOrigin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    }

    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }

    next();
  };
}
