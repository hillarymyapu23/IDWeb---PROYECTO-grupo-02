-- Lab 08 · Paso 1: crear la base de datos del proyecto.
-- Ejecútalo con un usuario que pueda crear bases (por ejemplo postgres):
--     psql -U postgres -f sql/01-crear-base.sql
-- Si prefieres no usar psql, "npm run db:init" hace este paso por ti.

CREATE DATABASE guias_bebe
  WITH ENCODING 'UTF8'
  TEMPLATE template0;
