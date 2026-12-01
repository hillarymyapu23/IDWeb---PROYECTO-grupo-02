// Imagen opcional de cada guía. El archivo se guarda en public/uploads con un nombre aleatorio
// (nunca el que manda el usuario) y su tipo se decide por el contenido real del archivo.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { fichas } = require('../data/store');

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

function fichaPropia(req, res) {
  const ficha = fichas.find(f => f.id === Number(req.params.id));
  if (!ficha) { res.status(404).json({ status: 'fail', message: 'Ficha no encontrada' }); return null; }
  if (ficha.userId !== req.session.userId) {
    res.status(403).json({ status: 'fail', message: 'Solo el autor de la ficha puede cambiar su imagen' });
    return null;
  }
  return ficha;
}

// POST /api/fichas/:id/imagen   (protegida, solo el autor; el cuerpo es la imagen en binario)
exports.subir = (req, res, next) => {
  const ficha = fichaPropia(req, res);
  if (!ficha) return;
  const ext = tipoReal(req.body);
  if (!ext) return res.status(415).json({ status: 'fail', message: 'Solo se aceptan imágenes JPG, PNG o WebP' });

  const nombre = crypto.randomBytes(16).toString('hex') + '.' + ext;
  fs.writeFile(path.join(CARPETA, nombre), req.body, { flag: 'wx' }, (err) => {
    if (err) return next(err);
    borrarArchivo(ficha.imagen); // reemplaza la anterior
    ficha.imagen = nombre;
    res.status(200).json({ status: 'success', data: { imagen: nombre } });
  });
};

// DELETE /api/fichas/:id/imagen   (protegida, solo el autor)
exports.quitar = (req, res) => {
  const ficha = fichaPropia(req, res);
  if (!ficha) return;
  borrarArchivo(ficha.imagen);
  delete ficha.imagen;
  res.status(200).json({ status: 'success', message: 'Imagen eliminada' });
};

exports.borrarArchivo = borrarArchivo;