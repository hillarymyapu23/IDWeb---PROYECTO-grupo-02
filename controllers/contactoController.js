const db = require('../db');
const asincrono = require('../middleware/asincrono');
const { ASUNTOS } = require('../data/categorias');
const { texto, email: validarEmail, idValido } = require('../middleware/validar');

const MAX_MENSAJES = 200; // tope para que la tabla no crezca sin límite si alguien abusa del formulario

// POST /api/contacto   (público)
exports.enviar = asincrono(async (req, res) => {
  // Campo trampa: está oculto para las personas; si viene lleno es un robot. Se responde "ok" y se descarta.
  if (typeof req.body.sitio === 'string' && req.body.sitio.trim() !== '') {
    return res.status(201).json({ status: 'success', message: 'Mensaje enviado' });
  }

  const nombre = texto(req.body.nombre, 2, 60);
  const email = validarEmail(req.body.email);
  const asunto = ASUNTOS.find(a => a.slug === req.body.asunto);
  const mensaje = texto(req.body.mensaje, 10, 1000);

  if (!nombre) return res.status(400).json({ status: 'fail', message: 'Escribe tu nombre (entre 2 y 60 caracteres)' });
  if (!email) return res.status(400).json({ status: 'fail', message: 'Escribe un correo válido para poder responderte' });
  if (!asunto) return res.status(400).json({ status: 'fail', message: 'Elige un asunto' });
  if (!mensaje) return res.status(400).json({ status: 'fail', message: 'El mensaje debe tener entre 10 y 1000 caracteres' });

  await db.query(
    'INSERT INTO mensajes (nombre, email, asunto, mensaje) VALUES ($1, $2, $3, $4)',
    [nombre, email, asunto.slug, mensaje]
  );
  // Conserva solo los últimos MAX_MENSAJES
  await db.query(
    'DELETE FROM mensajes WHERE id NOT IN (SELECT id FROM mensajes ORDER BY id DESC LIMIT $1)',
    [MAX_MENSAJES]
  );

  res.status(201).json({ status: 'success', message: 'Mensaje enviado. Te responderemos al correo que indicaste.' });
});

// GET /api/contacto   (protegida: solo asesores)
exports.listar = asincrono(async (req, res) => {
  const r = await db.query(
    'SELECT id, nombre, email, asunto, mensaje, creado_en AS fecha FROM mensajes ORDER BY id DESC'
  );
  res.status(200).json({ status: 'success', total: r.rows.length, data: r.rows });
});

// DELETE /api/contacto/:id   (protegida)
exports.eliminar = asincrono(async (req, res) => {
  const id = idValido(req.params.id);
  const r = id ? await db.query('DELETE FROM mensajes WHERE id = $1', [id]) : { rowCount: 0 };
  if (r.rowCount === 0) return res.status(404).json({ status: 'fail', message: 'Mensaje no encontrado' });
  res.status(200).json({ status: 'success', message: 'Mensaje eliminado' });
});