# Decisiones

Registro breve de decisiones técnicas. Formato: fecha, decisión, motivo y
alternativas descartadas. No duplicar contenido de `AGENTS.md`.

---

## 2026-12-12 — Fase 0: decisiones iniciales

### D-001 · Gestor de paquetes: npm
- **Decisión:** usar `npm` con **workspaces** (`frontend`, `backend`) desde un
  `package.json` raíz.
- **Motivo:** está disponible en el entorno (11.19.1), no requiere instalar otro
  gestor y los workspaces evitan duplicar dependencias comunes.
- **Alternativas descartadas:** pnpm/yarn (sin necesidad medible).
- **Estado:** *pendiente de autorización* para crear `package.json` e instalar.

### D-002 · Lenguaje: JavaScript puro con módulos ESM
- **Decisión:** JavaScript (no TypeScript) tanto en frontend como en backend, con
  `import`/`export` y modo estricto.
- **Motivo:** el stack fijado en `AGENTS.md` indica JavaScript; se evita una capa
  de compilación adicional. La validación de datos se hace en tiempo de
  ejecución con Zod.
- **Riesgo:** menos garantías estáticas; se compensa con Zod y pruebas.
- **Alternativas descartadas:** TypeScript (no contemplado en el stack; se puede
  reconsiderar con aprobación expresa).

### D-003 · Estructura: monolito modular en un solo repositorio
- **Decisión:** un repositorio con carpetas `frontend/` y `backend/`.
- **Motivo:** menor complejidad operativa en el MVP.

### D-004 · Base de datos: SQLite con migraciones propias
- **Decisión:** SQLite con migraciones versionadas y consultas parametrizadas.
- **Motivo:** volumen y concurrencia del MVP no justifican PostgreSQL; SQLite es
  reproducible y sin servidor. Se migrará solo si hay necesidad medida.
- **Alternativas descartadas:** PostgreSQL (complejidad innecesaria ahora).

### D-005 · Fechas: almacenar en UTC, mostrar en America/Lima
- **Decisión:** persistir ISO 8601 UTC; presentar en `DISPLAY_TIMEZONE`
  (`America/Lima` por defecto) desde `lib/` del frontend.
- **Motivo:** coherencia de datos y experiencia local.

### D-006 · Contratos de error uniformes
- **Decisión:** errores como `{ error: { code, message } }`, sin trazas internas.
- **Motivo:** seguridad y consistencia para el cliente.

### D-007 · Datos: fixtures sintéticos hasta tener proveedor autorizado
- **Decisión:** ningún dato real inventado; toda muestra de desarrollo va
  etiquetada como sintética. Detalle en [`DATA_SOURCES.md`](DATA_SOURCES.md).

### D-008 · git local, sin remoto
- **Decisión:** inicializar git localmente cuando se autorice; sin remotos ni
  `push` sin aprobación explícita.
- **Estado:** *pendiente de autorización*.

---

## 2026-12-12 — Fase 1: esqueleto funcional

### D-009 · Acceso a SQLite con `better-sqlite3`
- **Decisión:** `better-sqlite3` (Opción A) en lugar de `node:sqlite`.
- **Motivo:** API síncrona estable y ampliamente usada; los binarios
  precompilados funcionaron en Windows con Node 24 (verificado).
- **Nota:** npm 11 muestra un aviso de *install scripts* no aprobados; el módulo
  carga y opera correctamente, así que no se ejecutó `install-scripts approve`.
- **Alternativa descartada:** `node:sqlite` (API aún experimental).

### D-010 · CORS propio en lugar del paquete `cors`
- **Decisión:** middleware de ~15 líneas con lista blanca por `CORS_ORIGIN`.
- **Motivo:** el caso de uso es un único origen conocido; evita una dependencia.
- **Riesgo:** si se necesitan preflight avanzados o credenciales, se sustituye
  por el paquete `cors` con aprobación.

### D-011 · Un único `.env` en la raíz
- **Decisión:** el backend carga `/.env` (raíz) con `process.loadEnvFile`; el
  frontend lee ese mismo archivo mediante `envDir: '..'` en `vite.config.js`.
- **Motivo:** evitar dos archivos de entorno y confusión de rutas.

### D-012 · Inyección de la base de datos en `createApp`
- **Decisión:** `createApp({ db, version, corsOrigin })` recibe sus dependencias.
- **Motivo:** pruebas con SQLite en memoria y con dobles que fallan, sin tocar
  variables globales ni el disco.

### D-013 · Versionado de dependencias observado
- `express ^5.3.0`, `zod ^4.6.7`, `better-sqlite3 ^13.2.0`.
- `vitest ^5.1.2`, `supertest ^7.3.2`, `eslint ^10.17.0`, `@eslint/js ^10.0.1`,
  `globals ^17.15.0`.
- `react ^19.3.1`, `react-dom ^19.3.1`, `react-router-dom ^7.18.7`.
- `vite ^8.4.2`, `@vitejs/plugin-react ^6.3.1`, `tailwindcss ^4.3.5`,
  `@tailwindcss/vite ^4.3.5`.

---

## Pendiente de decidir

- Estrategia de fixtures sintéticos (JSON estático vs. generador con semilla).
- Momento de introducir shadcn/ui (previsto: Fase 2, al montar la UI de partidos).
- Si Vite debe leer el `.env` de la raíz mediante `envDir` o con un `.env` propio.
