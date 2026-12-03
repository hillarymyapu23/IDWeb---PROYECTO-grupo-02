// Prepara PostgreSQL para el proyecto. Uso: npm run db:init
// Se puede ejecutar varias veces: no duplica nada
const fs = require('fs');
const path = require('path');
require('dotenv').config();
const { Client } = require('pg');
const db = require('../db');
const { CATEGORIAS, ETAPAS, ASUNTOS } = require('../data/categorias');
const { FICHAS_EJEMPLO } = require('../data/seed');

const NOMBRE_BASE = process.env.DB_NAME || 'guias_bebe';

// la base se crea conectándose a la base de mantenimiento "postgres".
// CREATE DATABASE no admite parámetros ($1), por eso el nombre se valida con una lista estricta de caracteres.
async function crearBaseSiFalta() {
  if (process.env.DATABASE_URL) return; // en un servicio en la nube la base ya viene creada
  if (!/^[a-z_][a-z0-9_]*$/.test(NOMBRE_BASE)) {
    throw new Error(`DB_NAME "${NOMBRE_BASE}" no es válido: usa minúsculas, números y guion bajo.`);
  }
  const admin = new Client({
    user: process.env.DB_USER, host: process.env.DB_HOST, password: process.env.DB_PASSWORD,
    port: Number(process.env.DB_PORT) || 5432, database: 'postgres'
  });
  await admin.connect();
  try {
    const existe = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [NOMBRE_BASE]);
    if (existe.rowCount === 0) {
      await admin.query(`CREATE DATABASE "${NOMBRE_BASE}" WITH ENCODING 'UTF8' TEMPLATE template0`);
      console.log(`✔ Base de datos "${NOMBRE_BASE}" creada.`);
    } else {
      console.log(`✔ La base de datos "${NOMBRE_BASE}" ya existía.`);
    }
  } finally {
    await admin.end();
  }
}

async function main() {
  await crearBaseSiFalta();

  //tablas
  const sql = fs.readFileSync(path.join(__dirname, '..', 'sql', '02-esquema.sql'), 'utf8');
  await db.query(sql);
  console.log('✔ Tablas creadas o ya existentes.');

  //transacción: o se cargan todos los datos o ninguno
  const cliente = await db.pool.connect();
  try {
    await cliente.query('BEGIN');

    for (const c of CATEGORIAS) {
      await cliente.query(
        'INSERT INTO categorias (slug, nombre) VALUES ($1, $2) ON CONFLICT (slug) DO UPDATE SET nombre = EXCLUDED.nombre',
        [c.slug, c.nombre]
      );
    }
    for (const e of ETAPAS) {
      await cliente.query(
        'INSERT INTO etapas (slug, nombre, rango) VALUES ($1, $2, $3) ON CONFLICT (slug) DO UPDATE SET nombre = EXCLUDED.nombre, rango = EXCLUDED.rango',
        [e.slug, e.nombre, e.rango]
      );
    }
    for (const a of ASUNTOS) {
      await cliente.query(
        'INSERT INTO asuntos (slug, nombre) VALUES ($1, $2) ON CONFLICT (slug) DO UPDATE SET nombre = EXCLUDED.nombre',
        [a.slug, a.nombre]
      );
    }
    console.log(`✔ Catálogos: ${CATEGORIAS.length} categorías, ${ETAPAS.length} etapas, ${ASUNTOS.length} asuntos.`);

    const hay = await cliente.query('SELECT COUNT(*)::int AS n FROM fichas WHERE user_id IS NULL');
    if (hay.rows[0].n === 0) {
      const base = Date.parse('2026-11-01T12:00:00Z');
      for (let i = 0; i < FICHAS_EJEMPLO.length; i++) {
        const f = FICHAS_EJEMPLO[i];
        await cliente.query(
          `INSERT INTO fichas (user_id, categoria, etapa, titulo, producto, precio, edad, descripcion, creado_en)
           VALUES (NULL, $1, $2, $3, $4, $5, $6, $7, $8)`,
          [f.categoria, f.etapa, f.titulo, f.producto, f.precio, f.edad, f.descripcion, new Date(base + i * 3600 * 1000)]
        );
      }
      console.log(`✔ ${FICHAS_EJEMPLO.length} guías de ejemplo cargadas.`);
    } else {
      console.log('✔ Las guías de ejemplo ya estaban cargadas.');
    }

    await cliente.query('COMMIT');
  } catch (err) {
    await cliente.query('ROLLBACK');
    throw err;
  } finally {
    cliente.release();
  }

  console.log('\nListo. Ahora ejecuta: npm start');
}

main()
  .catch((err) => {
    console.error('\nNo se pudo preparar la base de datos:', err.message || err.code);
    if (err.code === '28P01') console.error('La contraseña de DB_PASSWORD en el .env no es la de tu usuario de PostgreSQL.');
    if (err.code === 'ECONNREFUSED') console.error('PostgreSQL no está encendido o DB_HOST/DB_PORT no son correctos.');
    if (err.code === '42501') console.error('Tu usuario no puede crear bases. Crea la base a mano con sql/01-crear-base.sql y vuelve a ejecutar.');
    process.exitCode = 1;
  })
  .finally(() => db.cerrar());
