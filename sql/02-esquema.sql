-- Lab 08: tablas, llaves y restricciones del portal "Primeros Pasos".
-- Se puede ejecutar varias veces sin error (IF NOT EXISTS):
--     psql -U postgres -d guias_bebe -f sql/02-esquema.sql
-- "npm run db:init" también lo ejecuta y además carga las categorías y las guías de ejemplo.
--
-- Modelo (1 usuario → N fichas; las tablas pequeñas son catálogos para garantizar integridad):
--
--   users 1 ──< fichas >── 1 categorias
--                     └──── 1 etapas
--   mensajes >── 1 asuntos
--   session   (la usa express-session, guarda las sesiones en la base)

-- ---------- Catálogos (su contenido sale de data/categorias.js) ----------
CREATE TABLE IF NOT EXISTS categorias (
  slug    VARCHAR(40) PRIMARY KEY,
  nombre  VARCHAR(80) NOT NULL
);

CREATE TABLE IF NOT EXISTS etapas (
  slug    VARCHAR(30) PRIMARY KEY,
  nombre  VARCHAR(40) NOT NULL,
  rango   VARCHAR(40) NOT NULL
);

CREATE TABLE IF NOT EXISTS asuntos (
  slug    VARCHAR(20) PRIMARY KEY,
  nombre  VARCHAR(80) NOT NULL
);

-- ---------- Asesores ----------
CREATE TABLE IF NOT EXISTS users (
  id             SERIAL PRIMARY KEY,
  nombre         VARCHAR(60)  NOT NULL,
  email          VARCHAR(120) NOT NULL UNIQUE,      -- no se repiten correos
  password_hash  VARCHAR(100) NOT NULL,             -- bcrypt (60 caracteres); nunca la contraseña
  creado_en      TIMESTAMPTZ  NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT users_email_minuscula CHECK (email = LOWER(email))
);

-- ---------- Guías (fichas) ----------
-- user_id NULL = guía del equipo (de ejemplo): ningún asesor puede editarla ni borrarla.
CREATE TABLE IF NOT EXISTS fichas (
  id              SERIAL PRIMARY KEY,
  user_id         INTEGER REFERENCES users(id) ON DELETE CASCADE,
  categoria       VARCHAR(40)  NOT NULL REFERENCES categorias(slug),
  etapa           VARCHAR(30)  NOT NULL REFERENCES etapas(slug),
  titulo          VARCHAR(80)  NOT NULL,
  producto        VARCHAR(100) NOT NULL,
  precio          NUMERIC(10,2) NOT NULL CHECK (precio > 0),
  edad            VARCHAR(40)  NOT NULL,
  descripcion     VARCHAR(500) NOT NULL,
  imagen          VARCHAR(40),                      -- nombre del archivo en public/uploads (opcional)
  creado_en       TIMESTAMPTZ  NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actualizado_en  TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_fichas_categoria ON fichas (categoria);
CREATE INDEX IF NOT EXISTS idx_fichas_user ON fichas (user_id);

-- ---------- Mensajes del formulario de contacto ----------
CREATE TABLE IF NOT EXISTS mensajes (
  id         SERIAL PRIMARY KEY,
  nombre     VARCHAR(60)   NOT NULL,
  email      VARCHAR(120)  NOT NULL,
  asunto     VARCHAR(20)   NOT NULL REFERENCES asuntos(slug),
  mensaje    VARCHAR(1000) NOT NULL,
  creado_en  TIMESTAMPTZ   NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ---------- Sesiones (connect-pg-simple): así el login sobrevive si se reinicia el servidor ----------
CREATE TABLE IF NOT EXISTS session (
  sid     VARCHAR      NOT NULL PRIMARY KEY,
  sess    JSON         NOT NULL,
  expire  TIMESTAMP(6) NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_session_expire ON session (expire);
