const bcrypt = require('bcryptjs');
const db = require('../db');
const asincrono = require('../middleware/asincrono');
const { texto, email: validarEmail } = require('../middleware/validar');

const SALT_ROUNDS = 10;
const PASSWORD_MIN = 8;
const PASSWORD_MAX_BYTES = 72; // bcrypt solo usa los primeros 72 bytes de la contraseña

// Hash de relleno: si el correo no existe igual hacemos un bcrypt.compare,
// así el login tarda lo mismo y no revela qué correos están registrados
const HASH_FALSO = bcrypt.hashSync('contraseña-que-nadie-usa', SALT_ROUNDS);

exports.register = asincrono(async (req, res, next) => {
  const nombre = texto(req.body.nombre, 2, 60);
  const email = validarEmail(req.body.email);
  const password = typeof req.body.password === 'string' ? req.body.password : '';

  if (!nombre) return res.status(400).json({ status: 'fail', message: 'Escribe tu nombre (entre 2 y 60 caracteres)' });
  if (!email) return res.status(400).json({ status: 'fail', message: 'Escribe un correo válido, por ejemplo asesor@correo.com' });
  if (password.length < PASSWORD_MIN) {
    return res.status(400).json({ status: 'fail', message: `La contraseña debe tener al menos ${PASSWORD_MIN} caracteres` });
  }
  if (Buffer.byteLength(password, 'utf8') > PASSWORD_MAX_BYTES) {
    return res.status(400).json({ status: 'fail', message: `La contraseña no puede superar los ${PASSWORD_MAX_BYTES} caracteres` });
  }

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS); // asíncrono, con salt automático

  try {
    // Consulta parametrizada: los valores viajan aparte de la sentencia SQL ($1, $2, $3)
    const r = await db.query(
      'INSERT INTO users (nombre, email, password_hash) VALUES ($1, $2, $3) RETURNING id, nombre, email',
      [nombre, email, passwordHash]
    );
    const user = r.rows[0];
    // Nunca se devuelve el hash
    res.status(201).json({ status: 'success', message: 'Cuenta creada', data: { id: user.id, nombre: user.nombre, email: user.email } });
  } catch (err) { 
    // 23505 = violación de UNIQUE: la propia base impide correos repetidos (aunque lleguen 2 peticiones a la vez)
    if (err.code === '23505') return res.status(409).json({ status: 'fail', message: 'Ese correo ya está registrado' });
    throw err;
  }
});

exports.login = asincrono(async (req, res, next) => {
  const email = validarEmail(req.body.email);
  const password = typeof req.body.password === 'string' ? req.body.password : '';

  let user = null;
  if (email) {
    const r = await db.query('SELECT id, nombre, email, password_hash FROM users WHERE email = $1', [email]);
    user = r.rows[0] || null;
  }
  const coincide = await bcrypt.compare(password, user ? user.password_hash : HASH_FALSO);

  // Mismo mensaje si falla el correo o la contraseña: no damos pistas a un atacante
  if (!user || !coincide) {
    return res.status(401).json({ status: 'fail', message: 'Correo o contraseña incorrectos' });
  }

  // regenerate() crea un ID de sesión nuevo al autenticarse (previene la fijación de sesión)
  req.session.regenerate((err) => {
    if (err) return next(err);
    req.session.userId = user.id; // Aquí se abre la sesión (se guarda en la tabla "session")
    req.session.save((err2) => {
      if (err2) return next(err2);
      res.status(200).json({ status: 'success', message: 'Sesión iniciada', data: { id: user.id, nombre: user.nombre, email: user.email } });
    });
  });
});

// Pública: responde siempre 200 para que el menú sepa si hay sesión sin generar un error 401 en la consola
exports.sesion = asincrono(async(req, res) => {
  let nombre = null;
  if (req.session && req.session.userId) {
    const r = await db.query('SELECT nombre FROM users WHERE id = $1', [req.session.userId]);
    nombre = r.rows[0] ? r.rows[0].nombre : null;
  }
  res.status(200).json({ status: 'success', data: { autenticado: nombre !== null, nombre } });
});

// Pública a propósito: si la sesión ya venció, cerrar sesión igual debe responder bien
exports.logout = (req, res, next) => {
  req.session.destroy((err) => {
    if (err) return next(err);
    res.clearCookie('connect.sid');
    res.status(200).json({ status: 'success', message: 'Sesión cerrada' });
  });
};