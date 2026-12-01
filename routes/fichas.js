const express = require('express');
const limitador = require('../middleware/limitador');
const imagen = require('../controllers/imagenController');
const authMiddleware = require('../middleware/auth');
const ctrl = require('../controllers/fichasController');
const router = express.Router();

// La imagen llega como binario (no JSON). Máximo 3 MB; el controlador revisa el tipo real.
const recibirImagen = express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: '3mb' });
const limiteImagen = limitador({ ventanaMs: 10 * 60 * 1000, max: 40, mensaje: 'Subiste muchas imágenes seguidas. Espera unos minutos.' });

router.get('/', ctrl.listar);                            // público
router.get('/mias', authMiddleware, ctrl.mias);          // solo asesor con sesión (va antes de /:id)
router.post('/', authMiddleware, ctrl.crear);            // solo asesor con sesión
router.put('/:id', authMiddleware, ctrl.actualizar);     // solo el autor
router.delete('/:id', authMiddleware, ctrl.eliminar);    // solo el autor
router.post('/:id/imagen', authMiddleware, limiteImagen, recibirImagen, imagen.subir); // solo el autor
router.delete('/:id/imagen', authMiddleware, imagen.quitar);                          // solo el autor

module.exports = router;