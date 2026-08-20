# Spec: Sistema de Procesamiento Asíncrono de Documentos

- **ID**: 001-document-processing
- **Fecha**: 2026-08-20
- **Estado**: ready-to-implement
- **Bounded context**: `document-processing` (único)
- **Repos**: `backend/` (Fastify+Prisma+Awilix), `frontend/` (Next.js 15 App Router)
- **Fuente**: `../../PRUEBA-TECNICA-FULLSTACK.md`

## 1. Problema / objetivo

Un usuario necesita cargar archivos CSV con datos de actividad (huella de carbono) sin
quedarse bloqueado esperando el procesamiento. El sistema debe aceptar el archivo,
responder de inmediato con un identificador, procesarlo en segundo plano (cola +
worker) y permitir consultar el avance y los resultados desde la UI.

Objetivo de la prueba: demostrar arquitectura empresarial (DDD + Clean + CQRS + Either),
integración de servicios (Postgres, SQS, S3) y full stack funcional end-to-end.

## 2. User stories

- Como **usuario**, quiero subir un CSV y recibir respuesta inmediata para no esperar el procesamiento.
- Como **usuario**, quiero ver la lista paginada de mis cargas con su estado para saber cuáles terminaron.
- Como **usuario**, quiero ver el detalle de una carga actualizándose solo (polling) para saber cuándo termina.
- Como **usuario**, quiero ver la tabla de datos procesados cuando la carga termina.
- Como **usuario**, quiero ver un mensaje de error claro y el conteo de filas fallidas cuando la carga falla.
- Como **usuario**, quiero un dashboard con totales por estado para tener visión general.

## 3. Criterios de aceptación

### Carga (POST /api/v1/uploads)
- [ ] Acepta `multipart/form-data` con campo `file`, solo `.csv` (extensión + mimetype), máx. 5 MB.
- [ ] Responde `201` en < 500 ms con `{ data: { id, status: "PENDING", fileName, createdAt } }`.
- [ ] Guarda el archivo en S3 (LocalStack) bajo `uploads/{uploadId}/{fileName}` y persiste `fileUrl`.
- [ ] Crea registro `Upload` en estado `PENDING` con `userId = "user-123"` (sin auth, ver §7).
- [ ] Publica mensaje `{ uploadId, fileKey }` en la cola SQS **después** de persistir (nunca antes).
- [ ] Rechaza con `400` + código de error si el archivo no es CSV o está vacío.

### Procesamiento asíncrono (worker)
- [ ] Worker es un proceso separado (`npm run worker`) que consume la cola por long-polling.
- [ ] Al tomar el mensaje pasa el upload a `PROCESSING` y setea `totalRows`.
- [ ] Parsea el CSV en streaming, valida fila a fila (§ Validaciones) y persiste las válidas en lote.
- [ ] Filas inválidas no abortan el proceso: se cuentan en `failedRows` y se registran sus motivos.
- [ ] Al terminar: `COMPLETED` si hay ≥1 fila válida; `FAILED` si 0 válidas o error irrecuperable, con `errorMessage`.
- [ ] Procesamiento idempotente: reprocesar el mismo mensaje no duplica `ActivityData`.
- [ ] Mensaje se elimina de la cola solo tras completar; en fallo repetido va a DLQ (si se implementa, ver §7).

### Consulta
- [ ] `GET /api/v1/uploads/:id` → estado + `totalRows`, `processedRows`, `failedRows`, `errorMessage`.
- [ ] `GET /api/v1/uploads?page=1&limit=10` → `{ data: [...], total, page, limit }`, orden `createdAt desc`.
- [ ] `GET /api/v1/uploads/:id/results` → `{ data: [{ category, amount, unit, date }] }` paginable.
- [ ] `GET /api/v1/uploads/stats` (dashboard) → conteos por estado. *(endpoint extra al enunciado)*
- [ ] `404` con código de error si el `id` no existe.

### Frontend
- [ ] `/` dashboard: totales (total, completados, en proceso, fallidos) + link a nueva carga.
- [ ] `/uploads/new`: drag & drop + selector, valida `.csv` en cliente, muestra progreso, redirige a `/uploads/:id`.
- [ ] `/uploads`: tabla paginada (10/pág.) con badges por estado (PENDING amarillo, PROCESSING azul, COMPLETED verde, FAILED rojo).
- [ ] `/uploads/:id`: polling cada 3 s mientras `PENDING|PROCESSING`, se detiene en estado terminal.
- [ ] `COMPLETED` → tabla de resultados; `FAILED` → mensaje de error; siempre botón volver.
- [ ] Estados loading / empty / error explícitos en cada vista.
- [ ] Tema único oscuro (sin toggle), consistente en todas las vistas (ver §9).

### Validaciones CSV
- [ ] Cabecera obligatoria exacta: `category,amount,unit,date`.
- [ ] `category` y `unit` no vacíos (trim).
- [ ] `amount` numérico > 0.
- [ ] `date` válida en formato `YYYY-MM-DD`.
- [ ] Cada fila inválida reporta `{ rowNumber, field, reason }`.

## 4. Contrato de API (fuente de verdad, lo definimos nosotros)

| Método | Ruta | Request | Response 2xx |
|---|---|---|---|
| POST | `/api/v1/uploads` | multipart `file` | 201 `{ data: { id, fileName, status, createdAt } }` |
| GET | `/api/v1/uploads/:id` | — | 200 `{ data: { id, fileName, status, totalRows, processedRows, failedRows, errorMessage, createdAt, updatedAt } }` |
| GET | `/api/v1/uploads` | `?page&limit` | 200 `{ data: [...], total, page, limit }` |
| GET | `/api/v1/uploads/:id/results` | `?page&limit` | 200 `{ data: [{ id, category, amount, unit, date }], total, page, limit }` |
| GET | `/api/v1/uploads/stats` | — | 200 `{ data: { total, pending, processing, completed, failed } }` |

Errores: `{ error: { code, message, details? } }` con `code` estable (`UPLOAD_NOT_FOUND`,
`INVALID_FILE_TYPE`, `FILE_TOO_LARGE`, `EMPTY_FILE`, `VALIDATION_ERROR`, `INTERNAL_ERROR`).
Todas las rutas llevan `schema` Fastify (JSON Schema) → Swagger en `/docs`.

## 5. Modelo de dominio

- **Aggregate root**: `Upload` (id, fileName, fileUrl, status, userId, totalRows, processedRows, failedRows, errorMessage, timestamps).
  Invariantes: transiciones válidas `PENDING → PROCESSING → COMPLETED|FAILED`; no se retrocede de estado terminal.
- **Entidad**: `ActivityData` (id, uploadId, category, amount, unit, date) — pertenece al agregado `Upload`.
- **Value objects**: `UploadStatus`, `FileName`, `Amount`, `ActivityDate`, `Category`, `Unit`.
- **Repositorios (interfaces en domain)**: `IUploadRepository`, `IActivityDataRepository`.
- **Puertos**: `IFileStorage`, `IMessagePublisher`, `IMessageConsumer`, `ICsvParser`.

## 6. Decisiones tomadas

- **Mensajería/Storage**: LocalStack real (SQS + S3) vía docker-compose, detrás de interfaces,
  con implementaciones alternativas en memoria/filesystem seleccionables por env (`QUEUE_DRIVER`, `STORAGE_DRIVER`).
- **Repo**: monorepo simple `prueba-tecnica-carbonbox/` con un solo git (`backend/`, `frontend/`, `docs/`).
- **Testing**: Jest unit (value objects, parser CSV, handlers) + integración (supertest sobre endpoints con DB de test)
  + Playwright e2e sobre el flujo crítico (subir CSV → ver COMPLETED → ver resultados).
- **UI**: Tailwind v4 + shadcn/ui, **un solo tema oscuro** minimalista (sin light mode ni toggle),
  drag&drop, skeletons, toasts. Detalle de tokens en §9.
- **Docs**: `USO-DE-IA.md` (obligatorio), diagrama AWS en Mermaid, diagrama de flujo, README con limitaciones.

## 7. Fuera de alcance

- Autenticación/autorización real → `userId` fijo `"user-123"` (permitido por el enunciado).
- Multi-tenancy, i18n, multi-bounded-context.
- Despliegue real en AWS: solo diagrama + Dockerfiles.
- DLQ y retry con backoff: **stretch goal** (se implementan solo si sobra tiempo; si no, se documentan).
- Formatos distintos de CSV (Excel, JSON).
- Light mode / theme toggle (decisión explícita: reduce superficie de UI y bugs de contraste).

## 8. Preguntas abiertas

- [NEEDS CLARIFICATION] ¿Límite de tamaño de archivo? Asumido 5 MB / 10 000 filas.
- [NEEDS CLARIFICATION] ¿`results` paginado o completo? Asumido paginado con `limit` por defecto 50.
- [NEEDS CLARIFICATION] ¿Fechas futuras válidas en `date`? Asumido sí (solo se valida formato).

---

## 9. Diseño visual (tema único oscuro)

Estética: **dark, moderno, minimalista** — tipo dashboard de producto (Linear / Vercel).
Sin light mode, sin toggle, sin variantes `dark:`. Todo por CSS variables en `globals.css`.

### Tokens

| Token | Valor | Uso |
|---|---|---|
| `--background` | `#0B0D0F` | fondo de app |
| `--surface` | `#131619` | cards, tablas, panel |
| `--surface-elevated` | `#191D21` | hover, dropdowns, modales |
| `--border` | `#242A30` | bordes 1px, separadores |
| `--foreground` | `#E8EDF2` | texto principal |
| `--muted-foreground` | `#8A949E` | labels, metadata |
| `--primary` | `#3DD68C` | acento (CarbonBox verde), botón principal |
| `--primary-foreground` | `#06120C` | texto sobre acento |
| `--status-pending` | `#F5B942` | badge PENDING |
| `--status-processing` | `#4C8DFF` | badge PROCESSING |
| `--status-completed` | `#3DD68C` | badge COMPLETED |
| `--status-failed` | `#F2555A` | badge FAILED |

### Reglas de UI
- Tipografía: Geist / Inter, `text-sm` base, números tabulares en tablas.
- Radios: `12px` en cards, `8px` en inputs/botones, `999px` en badges.
- Sin sombras pesadas: profundidad por color de superficie + borde de 1px.
- Badges de estado: fondo del color al 12% de opacidad + texto del color + punto de 6px.
- Layout: sidebar fija con 3 links (Dashboard, Uploads, Nueva carga) + contenido a `max-w-6xl`.
- Loading = skeletons (nunca spinner de página completa); vacío = ilustración textual + CTA.
- Feedback de acciones con toasts (sonner).
- Accesibilidad mínima: contraste AA sobre `--background`, foco visible, labels en inputs.

---

## 10. Herencia del repo real `carbonbox-backend`

Se revisó el backend de producción. **Convenciones que se replican** (dan la señal de
"conoce nuestro stack"):

- Naming: `{Action}{Entity}Command|Query|Handler|Controller`, `{...}RequestDto`/`{...}ResponseDto`.
  ⚠️ Los DTOs son **tipos + mapper**, no clases con `validate()` que lanza: la validación de entrada
  la hace el `schema` de Fastify y la de negocio los value objects. Duplicarla sería ruido.
- `private constructor` + `public static create(dependencies)` en todos los componentes.
- `type Dependencies = { readonly ... }` como único parámetro del constructor (DI por objeto, Awilix).
- Campos privados con `#` y `readonly`.
- `Either<Error, Result>` en handlers (`Left.create()` / `Right.create()`), errores de dominio
  con `getMetadata()` → `{ code, message, context, statusCode }`.
- Controllers finos: DTO → command/query → handler → mapear Either a respuesta HTTP; sin lógica.
- Rutas declarativas con `schema` (JSON Schema) por status code → Swagger automático en `/docs`.
- Envelope de respuesta `{ data: ... }` y de error `{ error: { code, message } }`.
- Un módulo DI por contexto (`DocumentProcessingModule.register(container)`).
- `BaseController` con helpers de respuesta (`createSuccessResponse` / `createCreatedResponse` / `createErrorResponse`).
- `AggregateRoot` + `ValueObject` base en `shared/domain` y **`ICommandBus` fino** (Map handler→instancia, sin registries ni auto-discovery): el árbol del enunciado los nombra explícitamente.
- Config centralizada con **convict** + `IConvictProps`; nada de `process.env` disperso.
- Mappers explícitos Prisma ↔ dominio (`PrismaUploadMapper.toDomain/toPersistence`).
- Estructura de carpetas `application|domain|infrastructure|presentation` por contexto.

**Lo que NO se copia** (y por qué), a documentar en el README:

| Del repo real | Decisión en la prueba | Razón |
|---|---|---|
| `@carbonbox/domain` (Either, Command, RootError, VOs) | Shared kernel propio en `src/shared/domain` | Paquete privado, no instalable; además el enunciado pide ver *tu* Either |
| Buses con **registries + auto-discovery + decorators** de handlers | `CommandBus`/`QueryBus` mínimos (~40 líneas, `Map<string, Handler>`) | El enunciado nombra `ICommandBus`, así que el bus va; lo que se corta es la maquinaria de discovery, que es indirección pura sin puntos |
| Decorators de autorización (`@RequiresAllPermissions`) y JWT | Sin auth, `userId = "user-123"` | Explícitamente permitido por el enunciado |
| `AuditMetadata` en cada response | Fuera | No lo pide el enunciado |
| Multi-DB (una por bounded context) | Una sola DB Postgres | Un solo bounded context |
| Route auto-discovery por glob | Registro explícito de `DocumentProcessingRoutes` | 1 archivo de rutas, glob no aporta |
| Sistema de errores categorizados CBX-* + feature flags | Errores tipados simples con `code` + `statusCode` | Versión reducida del mismo patrón |
| `try/catch` envolviendo todo el handler y devolviendo `Left.create(error as Error)` | Flujo Either-first; `try/catch` solo en el borde de infraestructura (Prisma, S3, SQS), traducido a error de dominio tipado | Es el único patrón del repo real que **no** copiamos: aplana los errores a `Error` y pierde el tipo. El enunciado además muestra el handler sin try/catch |

---

## 11. Entregables (checklist del enunciado)

```
prueba-tecnica-carbonbox/
├── backend/            # Node + TS + Fastify + Prisma + Awilix + worker
├── frontend/           # Next.js App Router + React Query + Axios + Tailwind
├── docs/
│   ├── arquitectura-aws.md      # diagrama Mermaid (VPC/ALB/ECS/RDS/S3/SQS/CW/Secrets)
│   ├── flujo-sistema.md         # diagrama de secuencia del flujo async
│   └── localstack.md            # qué es SQS/S3/LocalStack y cómo se usa aquí
├── docker-compose.yml  # postgres + localstack (s3, sqs)
├── README.md           # descripción, requisitos, instalación, arquitectura, decisiones, cómo probar, limitaciones
├── USO-DE-IA.md        # OBLIGATORIO: qué generé, qué corregí, qué aprendí, límites, tiempos
└── sample-data.csv     # ≥50 filas, incluye algunas inválidas para demostrar failedRows
```

Extra opcional: video demo 3–5 min (+3 pts).

### Diagrama AWS — componentes obligatorios
VPC con subnets públicas/privadas · ALB en públicas · ECS Fargate con **2 servicios**
(API 2+ tasks, Worker 1+ tasks con auto-scaling por `ApproximateNumberOfMessagesVisible`)
· RDS PostgreSQL Multi-AZ en privadas · S3 privado con lifecycle · SQS + DLQ
· CloudWatch (logs/métricas/alarmas) · Secrets Manager (credenciales DB).

---

## 12. Rúbrica de evaluación (mapa de puntos → dónde se ganan)

| Bloque | Pts | Ítems | Dónde se cubre |
|---|---|---|---|
| Arquitectura | 30 | Bounded context (8), CQRS (8), DDD (7), separación de capas (7) | Constitución Art. 1–5, §5, §10 |
| Backend | 25 | API Fastify (5), Prisma (5), **mensajería (8)**, worker procesa (7) | §3, §4, LocalStack SQS |
| Frontend | 20 | App Router (5), React Query (5), UI usable (5), **polling (5)** | §3 Frontend, §9 |
| AWS/Infra | 15 | Diagrama (6), docker-compose (4), env vars (3), Dockerfile (2) | §11, docker-compose, convict |
| Código limpio | 10 | Sin `any` (3), organización (3), errores (2), naming (2) | Art. 7, Art. 3, Art. 12 |
| **Bonus** | +20 | **USO-DE-IA (+5)**, tests unit (+5), integración (+3), logging (+2), DLQ (+2), retry (+2), UI pulida (+2), video (+3), aprendizajes (+2), diagrama de flujo (+2) | §6, §11 |

### Red flags a evitar (penalización severa)
1. Lógica de negocio en controllers → Art. 1 y Art. 3.
2. No funciona end-to-end → Art. 0: primero el camino feliz completo, después refinar.
3. Código copiado sin entender → cada pieza se explica en el README/USO-DE-IA.
4. No documentar uso de IA → `USO-DE-IA.md` se escribe **durante**, no al final.

### Green flags a exhibir
End-to-end funcionando · limitaciones honestas · commits atómicos con mensajes descriptivos ·
decisiones técnicas justificadas (por qué LocalStack, por qué adapters, por qué sin bus) ·
aprendizajes documentados.

---

## 13. Presupuesto de tiempo (guía, 4 h de referencia)

| Bloque | Tiempo | Entregable verificable |
|---|---|---|
| 0. Setup repo, docker-compose (pg + LocalStack), Prisma migrate | 30 min | `docker compose up` + tablas creadas |
| 1. Shared kernel (Either, errores, VOs) + dominio `Upload` | 25 min | Tests unit de VOs en verde |
| 2. Infra: Prisma repos + mappers + S3 storage + SQS publisher + DI | 40 min | Publica y lee un mensaje real de LocalStack |
| 3. API: 5 endpoints con CQRS + schemas + error handler | 40 min | Swagger `/docs` responde los 5 |
| 4. Worker: consumer + parser CSV + validación + estados | 40 min | CSV de 50 filas → COMPLETED con failedRows |
| 5. Frontend: layout dark, 4 páginas, React Query + polling | 55 min | Flujo completo en navegador |
| 6. Tests (unit + integración + e2e Playwright del flujo crítico) | 30 min | `npm test` y `npx playwright test` en verde |
| 7. Docs: README, USO-DE-IA, diagramas, sample-data | 30 min | Entregables de §11 completos |

Orden innegociable: **1 → 2 → 3 → 4 → 5 antes de pulir nada** (Art. 0).
