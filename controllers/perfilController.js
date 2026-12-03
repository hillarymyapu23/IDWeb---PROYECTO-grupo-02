const db = require('../db');
const asincrono = require('../middleware/asincrono');

exports.getPerfil = asincrono(async(req, res) => {
  const r = await db.query('SELECT id, nombre, email FROM users WHERE id = $1', [req.session.userId]); // sin hash
  if (r.rows.length === 0) return res.status(404).json({ status: 'fail', message: 'Usuario no encontrado' });
  res.status(200).json({ status: 'success', data: r.rows[0] });  
});
