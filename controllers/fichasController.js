// CRUD de guías (fichas) sobre PostgreSQL.
// REGLA DEL LAB 08: ningún dato del usuario se pega dentro del texto SQL. Todo valor va como
// parámetro ($1, $2, ...) y el driver pg lo envía aparte, así que no puede convertirse en código SQL
// (Inyección SQL). Lo único que se arma con texto es la estructura (WHERE / ORDER BY), y sale de
// listas fijas escritas aquí, nunca de lo que escribe el usuario.
const db = require('../db');
const asincrono = require('../middleware/asincrono');
const { CATEGORIAS, ETAPAS } = require('../data/categorias');
const { EQUIPO } = require('../data/seed');
const { borrarArchivo } = require('./imagenController');
const { texto, precio: validarPrecio, idValido } = require('../middleware/validar');

const SLUGS_CATEGORIA = CATEGORIAS.map(c => c.slug);
const SLUGS_ETAPA = ETAPAS.map(e => e.slug);

// Columnas que se muestran al público. NO se expone user_id; el nombre del asesor viene del JOIN.
const SELECT_PUBLICO = `
  SELECT f.id, f.categoria, f.etapa, f.titulo, f.producto, f.precio, f.edad, f.descripcion, f.imagen,
         f.creado_en AS creado, f.actualizado_en AS actualizado, u.nombre AS asesor
  FROM fichas f
  LEFT JOIN users u ON u.id = f.user_id`;

// Opciones de orden permitidas: el valor que llega por la URL solo ELIGE una; nunca se inserta en el SQL.
const ORDENES = {
  'precio-asc': 'f.precio ASC, f.id DESC',
  'precio-desc': 'f.precio DESC, f.id DESC',
  recientes: 'f.id DESC'
};

// Para buscar sin importar mayúsculas ni tildes: "cuna" encuentra "Cuña", "lluvia" encuentra "LLUVIA"
const normalizar = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Forma pública de una fila: textos del equipo si no hay autor, y sin campos vacíos
function publica(fila) {
  const { asesor, imagen, actualizado, ...resto } = fila;
  const f = { ...resto, asesor: asesor || EQUIPO };
  if (imagen) f.imagen = imagen;
  if (actualizado) f.actualizado = actualizado;
  return f;
}

// Valida y normaliza el cuerpo de una ficha. Devuelve { error } o { valores }.
function validar(body) {
  const titulo = texto(body.titulo, 5, 80);
  const producto = texto(body.producto, 3, 100);
  const edad = texto(body.edad, 1, 40);
  const descripcion = texto(body.descripcion, 10, 500);
  const precio = validarPrecio(body.precio);

  if (!SLUGS_CATEGORIA.includes(body.categoria)) return { error: 'Elige una categoría válida' };
  if (!SLUGS_ETAPA.includes(body.etapa)) return { error: 'Elige una etapa válida' };
  if (!titulo) return { error: 'El título debe tener entre 5 y 80 caracteres' };
  if (!producto) return { error: 'El producto debe tener entre 3 y 100 caracteres' };
  if (!precio) return { error: 'El precio debe ser un número mayor que 0' };
  if (!edad) return { error: 'Indica la edad recomendada (hasta 40 caracteres)' };
  if (!descripcion) return { error: 'La descripción debe tener entre 10 y 500 caracteres' };

  return { valores: { categoria: body.categoria, etapa: body.etapa, titulo, producto, precio, edad, descripcion } };
}

async function buscarPublica(id) {
  const r = await db.query(`${SELECT_PUBLICO} WHERE f.id = $1`, [id]);
  return r.rows[0] ? publica(r.rows[0]) : null;
}

// GET /api/fichas?categoria=&etapa=&q=&orden=&ids=&limit=   (público)
exports.listar = asincrono(async (req, res) => {
  const { categoria, etapa, q, orden, ids, limit } = req.query;

  // Se van acumulando condiciones con marcadores ($1, $2...) y sus valores en "valores"
  const condiciones = [];
  const valores = [];
  const agregar = (sql, valor) => {
    valores.push(valor);
    condiciones.push(sql.replace('?', '$' + valores.length));
  };

  if (typeof categoria === 'string' && categoria) agregar('f.categoria = ?', categoria);
  if (typeof etapa === 'string' && etapa) agregar('f.etapa = ?', etapa);
  if (typeof ids === 'string' && ids) {
    const lista = ids.split(',').map(Number).filter(n => Number.isInteger(n) && n > 0 && n <= 2147483647).slice(0, 100);
    agregar('f.id = ANY(?::int[])', lista);
  }
  if (typeof q === 'string' && q.trim()) {
    // Se escapan % y _ para que se busquen como texto normal, y se ignoran las tildes en ambos lados
    const t = normalizar(q.trim()).replace(/[\\%_]/g, '\\$&');
    agregar(
      `LOWER(TRANSLATE(f.titulo || ' ' || f.producto || ' ' || f.descripcion || ' ' || f.edad,
                       'áéíóúüñÁÉÍÓÚÜÑ', 'aeiouunAEIOUUN')) LIKE ?`,
      `%${t}%`
    );
  }

  const where = condiciones.length ? 'WHERE ' + condiciones.join(' AND ') : '';
  const orderBy = ORDENES[orden] || ORDENES.recientes;
  const tope = Math.min(Math.max(parseInt(limit, 10) || 100, 1), 100);
  valores.push(tope);

  const lista = await db.query(
    `${SELECT_PUBLICO} ${where} ORDER BY ${orderBy} LIMIT $${valores.length}`,
    valores
  );
  // El total sin límite: misma condición, sin el LIMIT (que es el último valor)
  const cuenta = await db.query(`SELECT COUNT(*)::int AS total FROM fichas f ${where}`, valores.slice(0, -1));

  res.status(200).json({ status: 'success', total: cuenta.rows[0].total, data: lista.rows.map(publica) });
});

// GET /api/fichas/mias   (protegida)
exports.mias = asincrono(async (req, res) => {
  const r = await db.query(`${SELECT_PUBLICO} WHERE f.user_id = $1 ORDER BY f.id DESC`, [req.session.userId]);
  res.status(200).json({ status: 'success', total: r.rows.length, data: r.rows.map(publica) });
});

// POST /api/fichas   (protegida)
exports.crear = asincrono(async (req, res) => {
  const { error, valores } = validar(req.body);
  if (error) return res.status(400).json({ status: 'fail', message: error });

  const r = await db.query(
    `INSERT INTO fichas (user_id, categoria, etapa, titulo, producto, precio, edad, descripcion)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
    [req.session.userId, valores.categoria, valores.etapa, valores.titulo, valores.producto,
     valores.precio, valores.edad, valores.descripcion]
  );
  res.status(201).json({ status: 'success', data: await buscarPublica(r.rows[0].id) });
});

// PUT /api/fichas/:id   (protegida, solo el autor)
exports.actualizar = asincrono(async (req, res) => {
  const id = idValido(req.params.id);
  const actual = id ? await db.query('SELECT user_id FROM fichas WHERE id = $1', [id]) : { rows: [] };
  if (actual.rows.length === 0) return res.status(404).json({ status: 'fail', message: 'Ficha no encontrada' });
  if (actual.rows[0].user_id !== req.session.userId) {
    return res.status(403).json({ status: 'fail', message: 'Solo el autor de la ficha puede editarla' });
  }
  const { error, valores } = validar(req.body);
  if (error) return res.status(400).json({ status: 'fail', message: error });

  await db.query(
    `UPDATE fichas
        SET categoria = $1, etapa = $2, titulo = $3, producto = $4, precio = $5,
            edad = $6, descripcion = $7, actualizado_en = CURRENT_TIMESTAMP
      WHERE id = $8 AND user_id = $9`,
    [valores.categoria, valores.etapa, valores.titulo, valores.producto, valores.precio,
     valores.edad, valores.descripcion, id, req.session.userId]
  );
  res.status(200).json({ status: 'success', data: await buscarPublica(id) });
});

// DELETE /api/fichas/:id   (protegida, solo el autor)
exports.eliminar = asincrono(async (req, res) => {
  const id = idValido(req.params.id);
  const actual = id ? await db.query('SELECT user_id, imagen FROM fichas WHERE id = $1', [id]) : { rows: [] };
  if (actual.rows.length === 0) return res.status(404).json({ status: 'fail', message: 'Ficha no encontrada' });
  if (actual.rows[0].user_id !== req.session.userId) {
    return res.status(403).json({ status: 'fail', message: 'Solo el autor de la ficha puede eliminarla' });
  }
  await db.query('DELETE FROM fichas WHERE id = $1 AND user_id = $2', [id, req.session.userId]);
  borrarArchivo(actual.rows[0].imagen);
  res.status(200).json({ status: 'success', message: 'Ficha eliminada' });
});