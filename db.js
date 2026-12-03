// Conexión a PostgreSQL con un Pool de Conexiones (Lab 08).
// Un Pool mantiene abiertas varias conexiones y las reutiliza: abrir una conexión nueva por cada
// petición HTTP sería lento y saturaría al servidor de base de datos.
// Las credenciales salen del archivo .env (nunca van escritas en el código).
require('dotenv').config();
const { Pool, types } = require('pg');

// PostgreSQL devuelve NUMERIC como texto ("1450.00") para no perder precisión.
// Nuestros precios son soles con 2 decimales, así que se convierten a número.
types.setTypeParser(1700, (valor) => parseFloat(valor));

const config = process.env.DATABASE_URL
  // Opcional: una sola cadena de conexión (la usan servicios como Render o Railway en el Lab 09)
  ? { connectionString: process.env.DATABASE_URL }
  : {
      user: process.env.DB_USER,
      host: process.env.DB_HOST,
      database: process.env.DB_NAME,
      password: process.env.DB_PASSWORD,
      port: Number(process.env.DB_PORT) || 5432
    };

const pool = new Pool({
  ...config,
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
  max: 10,                       // como máximo 10 conexiones abiertas a la vez
  idleTimeoutMillis: 30000,      // una conexión sin uso se cierra a los 30 s
  connectionTimeoutMillis: 5000  // si no hay base de datos, falla en 5 s en vez de colgarse
});

// Si una conexión inactiva se cae (por ejemplo se reinició PostgreSQL), no debe tumbar el servidor.
pool.on('error', (err) => console.error('Error en una conexión inactiva del pool:', err.message));

module.exports = {
  // Siempre con parámetros: db.query('SELECT * FROM fichas WHERE id = $1', [id])
  query: (texto, parametros) => pool.query(texto, parametros),
  pool,
  cerrar: () => pool.end()
};