// Crea el archivo .env con un SESSION_SECRET aleatorio y los datos de PostgreSQL. Uso: npm run setup
// Después abre el .env y escribe en DB_PASSWORD la contraseña de tu usuario de PostgreSQL.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const destino = path.join(__dirname, '..', '.env');

if (fs.existsSync(destino)) {
  console.log('Ya existe un archivo .env: no se modificó.');
  process.exit(0);
}

const secreto = crypto.randomBytes(32).toString('hex');
const contenido = [
  'PORT=3000',
  'NODE_ENV=development',
  `SESSION_SECRET=${secreto}`,
  '',
  '# PostgreSQL (Lab 08). Cambia DB_PASSWORD por la contraseña de tu usuario.',
  'DB_USER=postgres',
  'DB_PASSWORD=',
  'DB_HOST=localhost',
  'DB_PORT=5432',
  'DB_NAME=guias_bebe',
  ''
].join('\n');

fs.writeFileSync(destino, contenido, { mode: 0o600 });
console.log('Archivo .env creado con un SESSION_SECRET aleatorio.');
console.log('Abre el .env y escribe tu contraseña de PostgreSQL en DB_PASSWORD. No lo subas a GitHub.');