// Express 4 no atrapa los errores de funciones async: una promesa rechazada dejaría la petición colgada.
// Este envoltorio manda cualquier error al middleware de errores (errorHandler) con next(err).
module.exports = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);