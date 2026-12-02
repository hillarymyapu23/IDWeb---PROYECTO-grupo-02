// Middleware de errores: se reconoce porque tiene 4 parámetros (err, req, res, next).
module.exports = (err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ status: 'fail', message: 'El cuerpo de la petición no es un JSON válido' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ status: 'fail', message: 'La petición es demasiado grande' });
  }
  // PostgreSQL apagado o inalcanzable: es un problema temporal, no un fallo del código (503)
  if (['ECONNREFUSED', 'ETIMEDOUT', 'ENOTFOUND', '57P01', '08006', '08001'].includes(err.code)
      || /timeout exceeded when trying to connect/i.test(err.message || '')) {
    console.error('Base de datos no disponible:', err.message || err.code);
    return res.status(503).json({ status: 'error', message: 'El servicio no está disponible por ahora. Intenta en unos minutos.' });
  }
  console.error(err);
  res.status(500).json({ status: 'error', message: 'Error interno del servidor' });
};