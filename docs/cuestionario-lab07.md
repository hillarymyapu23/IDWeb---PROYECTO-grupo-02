# Cuestionario teórico · Lab 08 (PostgreSQL, Pool de Conexiones, consultas parametrizadas, Fetch API)

**1. ¿Cómo ocurre una Inyección SQL y por qué las consultas parametrizadas la neutralizan?**

La inyección ocurre cuando el programa **arma la sentencia SQL pegando texto que escribió el usuario**. Ejemplo vulnerable:

```js
db.query("SELECT * FROM users WHERE email = '" + email + "'");
```

Si alguien escribe `x' OR '1'='1` como correo, la sentencia que llega a la base queda `... WHERE email = 'x' OR '1'='1'`, que es verdadera para todas las filas: el atacante entra sin contraseña (o, con `'; DROP TABLE fichas; --`, borra datos). La base no puede distinguir entre "la parte del programador" y "la parte del atacante", porque todo llegó como un único texto.

Con una consulta parametrizada la sentencia y los valores viajan **por separado**:

```js
db.query('SELECT id FROM users WHERE email = $1', [email]);
```

PostgreSQL recibe primero la estructura (`WHERE email = $1`) y la analiza; después recibe el valor y lo trata **solo como un dato**, nunca como código. Aunque el valor sea `x' OR '1'='1`, se compara como el texto literal completo y no encuentra ningún correo. En el proyecto todo `INSERT`, `SELECT`, `UPDATE` y `DELETE` usa `$1, $2, ...`. Lo único que se arma con texto es el `ORDER BY`, y sale de una lista fija (`ORDENES` en `fichasController.js`): el valor de la URL solo *elige* una opción, no se pega en el SQL. Se comprobó con `?q=' OR 1=1; DROP TABLE fichas;--` y `orden=id; DROP TABLE fichas`: la tabla sigue intacta.

**2. Ventaja técnica de un Pool de Conexiones (`pg.Pool`) frente a una conexión nueva por petición.**

Abrir una conexión a PostgreSQL es caro: hay que establecer el socket TCP, negociar, autenticar y que el servidor cree un proceso para atenderla (decenas de milisegundos, y memoria en el servidor). Si se hiciera en cada petición HTTP, la base se saturaría con muchas visitas (PostgreSQL tiene un máximo de conexiones, 100 por defecto) y cada respuesta sería más lenta.

Un Pool mantiene un grupo de conexiones **ya abiertas y reutilizables** (en `db.js`, máximo 10): cada consulta toma una libre, la usa y la devuelve. Si hay más peticiones que conexiones, esperan su turno en lugar de abrir conexiones sin límite. Así se reduce la latencia, se controla cuántos recursos consume la aplicación y se aprovecha la concurrencia. Además el Pool cierra las conexiones inactivas (`idleTimeoutMillis`) y falla rápido si no hay base (`connectionTimeoutMillis`). Para una transacción (como la carga de datos de `scripts/init-db.js`) se pide una conexión con `pool.connect()` y se libera con `release()`.

**3. ¿Qué es CORS y cómo se configura en Express?**

Los navegadores aplican la **política del mismo origen**: una página cargada desde un origen (protocolo + dominio + puerto) no puede leer las respuestas de otro origen. Por ejemplo, un front en `http://localhost:5173` no puede hacer `fetch` a una API en `http://localhost:3000`. **CORS (Cross-Origin Resource Sharing)** es el mecanismo para relajar esa regla de forma controlada: el servidor responde con cabeceras (`Access-Control-Allow-Origin`, `-Methods`, `-Headers`, `-Credentials`) que indican qué orígenes tienen permiso. Para peticiones "no simples" (por ejemplo `PUT`, `DELETE` o JSON con credenciales) el navegador envía antes una petición de verificación `OPTIONS` (*preflight*).

En Express se configura con el paquete `cors`:

```js
const cors = require('cors');
app.use(cors({
  origin: 'http://localhost:5173',   // solo este origen, no '*'
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  credentials: true                  // permite enviar la cookie de sesión
}));
```
