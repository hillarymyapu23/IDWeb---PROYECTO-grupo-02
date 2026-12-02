// Imagen opcional de cada guía. El archivo se guarda en public/uploads con un nombre aleatorio
// (nunca el que manda el usuario) y su tipo se decide por el contenido real del archivo.
// En PostgreSQL solo se guarda el NOMBRE del archivo (columna fichas.imagen), no la foto.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const db = require('../db');
const { idValido } = require('../middleware/validar');

const CARPETA = path.join(__dirname, '..', 'public', 'uploads');
fs.mkdirSync(CARPETA, { recursive: true });

// Reconoce JPG, PNG y WebP mirando los primeros bytes (la firma del formato).
function tipoReal(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP') return 'webp';
  return null;
}

// Solo borra nombres con el formato que generamos nosotros (evita rutas manipuladas).
function borrarArchivo(nombre) {
  if (typeof nombre !== 'string' || !/^[a-f0-9]{32}\.(jpg|png|webp)$/.test(nombre)) return;
  fs.unlink(path.join(CARPETA, nombre), () => {});
}

// Busca la ficha y comprueba que quien pide sea su autor. Devuelve la fila o null (ya respondió el error).
async function fichaPropia(req, res) {
  const id = idValido(req.params.id);
  const r = id ? await db.query('SELECT id, user_id, imagen FROM fichas WHERE id = $1', [id]) : { rows: [] };
  if (r.rows.length === 0) { res.status(404).json({ status: 'fail', message: 'Ficha no encontrada' }); return null; }
  if (r.rows[0].user_id !== req.session.userId) {
    res.status(403).json({ status: 'fail', message: 'Solo el autor de la ficha puede cambiar su imagen' });
    return null;
  }
  return r.rows[0];
}

// POST /api/fichas/:id/imagen   (protegida, solo el autor; el cuerpo es la imagen en binario)
exports.subir = async (req, res, next) => {
  try {
    const ficha = await fichaPropia(req, res);
    if (!ficha) return;
    const ext = tipoReal(req.body);
    if (!ext) return res.status(415).json({ status: 'fail', message: 'Solo se aceptan imágenes JPG, PNG o WebP' });

    const nombre = crypto.randomBytes(16).toString('hex') + '.' + ext;
    fs.writeFile(path.join(CARPETA, nombre), req.body, { flag: 'wx' }, async (err) => {
      try {
        if (err) return next(err);
        await db.query('UPDATE fichas SET imagen = $1 WHERE id = $2', [nombre, ficha.id]);
        borrarArchivo(ficha.imagen); // reemplaza la anterior
        res.status(200).json({ status: 'success', data: { imagen: nombre } });
      } catch (e) { next(e); }
    });
  } catch (e) { next(e); }
};

// DELETE /api/fichas/:id/imagen   (protegida, solo el autor)
exports.quitar = async (req, res, next) => {
  try {
    const ficha = await fichaPropia(req, res);
    if (!ficha) return;
    await db.query('UPDATE fichas SET imagen = NULL WHERE id = $1', [ficha.id]);
    borrarArchivo(ficha.imagen);
    res.status(200).json({ status: 'success', message: 'Imagen eliminada' });
  } catch (e) { next(e); }
};

exports.borrarArchivo = borrarArchivo;