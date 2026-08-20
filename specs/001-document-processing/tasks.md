# Tasks: Sistema de Procesamiento Asíncrono de Documentos

- **Plan**: ./plan.md · **Spec**: ./spec.md · **Constitution**: ../../.sdd/constitution.md
- `[P]` = paralelizable con la tarea anterior (no comparten archivo ni dependencia).
- 🔴 = bloqueante del camino feliz (Art. 0: si esto no corre, no se avanza).
- 📝 = punto de commit atómico (Art. 10).
- ✅ = checkpoint verificable con un comando.

---

## F0 — Setup e infraestructura local (30')

- [ ] **T001** 🔴 Scaffold backend: `npm init`, deps de plan §1, `tsconfig.json` estricto
      (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, target ES2022, outDir build),
      `.eslintrc`, `.prettierrc`, `.gitignore` — `backend/`
- [ ] **T002** [P] Scaffold frontend: `npx create-next-app@latest frontend --ts --app --tailwind --eslint --src-dir`,
      quitar boilerplate de Next — `frontend/`
- [ ] **T003** 🔴 `docker-compose.yml` (postgres 15 + localstack 3 con healthchecks) — raíz
- [ ] **T004** 🔴 `docker/localstack/init-aws.sh`: bucket `carbonbox-uploads`, cola `file-processing`,
      `file-processing-dlq` + `RedrivePolicy` maxReceiveCount 3, visibility timeout 60 — `docker/localstack/`
- [ ] **T005** 🔴 Config convict: `IConvictProps.ts` + `index.ts` con todas las vars de plan §3.3;
      `.env.example` versionado, `.env` ignorado — `backend/src/config/`
- [ ] **T006** 🔴 `schema.prisma` de plan §3.5 + `npx prisma migrate dev --name init` + `prisma generate`
      — `backend/src/document-processing/infrastructure/persistence/models/`
- [ ] **T007** Scripts npm backend: `dev`, `worker`, `build`, `start`, `lint`, `test`, `prisma:*` — `backend/package.json`
- [ ] **T008** ✅ **Checkpoint F0**: `docker compose up -d` → `pg_isready` OK, `awslocal sqs list-queues`
      muestra las 2 colas, `awslocal s3 ls` muestra el bucket, `npx prisma studio` abre con las 2 tablas
- 📝 `chore: setup backend, frontend, docker compose y schema inicial`

---

## F1 — Shared kernel + dominio (25')

- [ ] **T009** 🔴 `Either.ts`: `IEither<L,R>`, `Left.create()`, `Right.create()`, type guards
      `isLeft()/isRight()` — `backend/src/shared/domain/`
- [ ] **T010** [P] `AggregateRoot.ts` + `ValueObject.ts` (base con `equals()` y `toPrimitives()`)
      — `backend/src/shared/domain/`
- [ ] **T011** [P] `DomainError.ts` (abstract, `getMetadata(): { code, message, statusCode, context? }`)
      + `ErrorCode.ts` (enum: `UPLOAD_NOT_FOUND`, `INVALID_FILE_TYPE`, `FILE_TOO_LARGE`, `EMPTY_FILE`,
      `INVALID_STATUS_TRANSITION`, `VALIDATION_ERROR`, `FILE_PROCESSING_FAILED`, `INTERNAL_ERROR`)
      — `backend/src/shared/domain/errors/`
- [ ] **T012** 🔴 Value objects con `static create(): IEither<DomainError, VO>`:
      `UploadStatus` (+ `canTransitionTo()`, `isTerminal()`), `FileName` (extensión `.csv`, largo, sanitizado),
      `Amount` (> 0, numérico), `ActivityDate` (`YYYY-MM-DD` estricto), `Category`, `Unit` (no vacíos, trim)
      — `backend/src/document-processing/domain/value-objects/`
- [ ] **T013** 🔴 Entidades: `Upload` (aggregate root, `create()`, `markProcessing()`, `markCompleted()`,
      `markFailed()` → todas devuelven `IEither`, invariante de transición dentro de la entidad),
      `ActivityData` — `backend/src/document-processing/domain/entities/`
- [ ] **T014** [P] Interfaces de repositorio `IUploadRepository` (`save`, `findById`, `findManyPaginated`,
      `countByStatus`) e `IActivityDataRepository` (`saveMany`, `findByUploadIdPaginated`, `countByUploadId`)
      — `backend/src/document-processing/domain/repositories/`
- [ ] **T015** [P] Contratos compartidos: `ICommandHandler`, `IQueryHandler`, `ILogger`,
      `IMessagePublisher`, `IMessageConsumer`, `IFileStorage` — `backend/src/shared/{application,infrastructure}/`
- [ ] **T016** ✅ Tests unitarios de VOs y de `Upload` (transiciones válidas e inválidas)
      — `backend/tests/unit/domain/` · `npm test` en verde
- 📝 `feat(domain): shared kernel con Either y agregado Upload`

---

## F2 — Infraestructura (40')

- [ ] **T017** 🔴 `PrismaClientFactory` (singleton, `DATABASE_URL` desde convict)
      — `backend/src/document-processing/infrastructure/persistence/`
- [ ] **T018** 🔴 Mappers `PrismaUploadMapper` / `PrismaActivityDataMapper` (`toDomain` / `toPersistence`,
      reconstitución de VOs sin revalidar) — `.../persistence/mappers/`
- [ ] **T019** 🔴 `PrismaUploadRepository` + `PrismaActivityDataRepository`
      (`saveMany` usa `createMany({ skipDuplicates: true })`) — `.../persistence/repositories/`
- [ ] **T020** 🔴 Storage: `S3FileStorage` (SDK v3, `endpoint` + `forcePathStyle` para LocalStack)
      y `LocalFileStorage` (fs en `./storage/`) — `.../infrastructure/storage/`
- [ ] **T021** 🔴 Messaging: `SqsMessagePublisher`, `SqsMessageConsumer` (long polling 20s, batch 10,
      `deleteMessage` explícito), `InMemoryMessageQueue` (implementa publisher+consumer)
      — `.../infrastructure/messaging/`
- [ ] **T022** [P] `PinoLogger` implementando `ILogger` (nivel por env, pretty solo en dev)
      — `backend/src/shared/infrastructure/logging/`
- [ ] **T023** 🔴 `DocumentProcessingModule.register(container)`: registra repos, mappers, storage y queue
      **según `STORAGE_DRIVER` / `QUEUE_DRIVER`** (Art. 6), handlers y controllers
      — `.../infrastructure/dependency-injection/`
- [ ] **T024** ✅ **Checkpoint F2**: script temporal que publica un mensaje y lo lee de la cola real de
      LocalStack, y sube/descarga un archivo del bucket
- 📝 `feat(infra): repos prisma, storage s3/local y mensajería sqs/memoria`

---

## F3 — API REST (40')

- [ ] **T025** 🔴 `CommandBus` / `QueryBus` (`Map<string, Handler>`, `register()`, `execute()`) + interfaces
      — `backend/src/shared/application/buses/`
- [ ] **T026** 🔴 Excepciones de aplicación: `UploadNotFoundError` (404), `InvalidFileError` (400),
      `FileProcessingError` (500) — `.../application/exceptions/`
- [ ] **T027** 🔴 `CreateUploadCommand` + `CreateUploadCommandHandler`: valida `FileName`, guarda en storage,
      persiste `Upload` PENDING, **publica el mensaje después de persistir** — `.../application/commands/`
- [ ] **T028** [P] Queries + handlers: `GetUploadByIdQuery`, `ListUploadsQuery` (paginada),
      `GetUploadResultsQuery` (paginada), `GetUploadStatsQuery` (conteo por estado) — `.../application/queries/`
- [ ] **T029** [P] DTOs request/response como **tipos + mapper** (sin clases con `validate()`)
      — `.../application/dtos/`
- [ ] **T030** 🔴 `BaseController` + `ErrorHandler` central de Fastify (mapea `DomainError.getMetadata()`
      → status; desconocido → 500 `INTERNAL_ERROR`; **cero try/catch en controllers**, Art. 3)
      — `backend/src/shared/infrastructure/http/`
- [ ] **T031** 🔴 5 controllers: `CreateUpload`, `GetUploadById`, `ListUploads`, `GetUploadResults`,
      `GetUploadStats` — `.../presentation/controllers/`
- [ ] **T032** 🔴 `DocumentProcessingRoutes` con `schema` JSON por status code + `SwaggerSchemas`
      (`successEnvelope`, `errorResponse`, `pagination`) — `.../presentation/routes/`
- [ ] **T033** 🔴 `FastifyServer` (cors, multipart con `UPLOAD_MAX_BYTES`, swagger en `/docs`),
      `App.ts`, `main/index.ts` — `backend/src/{shared/infrastructure/server,main}/`
- [ ] **T034** ✅ **Checkpoint F3**: `npm run dev` → `/docs` lista los 5 endpoints;
      `curl -F file=@sample-data.csv localhost:8000/api/v1/uploads` → 201 con `status: PENDING`;
      `awslocal sqs receive-message` muestra el mensaje encolado
- 📝 `feat(api): endpoints CQRS de uploads con swagger y manejo central de errores`

---

## F4 — Worker y procesamiento (40') 🔴 **núcleo de la prueba**

- [ ] **T035** 🔴 `CsvParserService` (clase pura): valida cabecera exacta, parsea en streaming,
      construye VOs por fila, acumula `{ rowNumber, field, reason }`, corta en `UPLOAD_MAX_ROWS`
      — `.../application/services/`
- [ ] **T036** ✅ [P] Tests unitarios del parser con fixtures: válido, filas inválidas, archivo vacío,
      cabecera incorrecta, `amount` negativo, fecha mala — `backend/tests/unit/services/`
- [ ] **T037** 🔴 `ProcessFileCommand` + `ProcessFileCommandHandler`: guard de idempotencia
      (upload inexistente o terminal → ack), `markProcessing`, stream → chunks de 500 → `saveMany`,
      contadores, `validationErrors` (máx 50), `markCompleted`/`markFailed` — `.../application/commands/`
- [ ] **T038** 🔴 `FileProcessingWorker`: resuelve **el mismo container** que la API, `consume()`,
      borra el mensaje solo tras éxito, apagado ordenado con SIGTERM/SIGINT — `backend/src/workers/`
- [ ] **T039** `sample-data.csv`: 50 filas válidas + 5 inválidas a propósito — raíz
- [ ] **T040** ✅ 🔴 **CHECKPOINT DE HUMO (bloqueante, plan §10)**: `npm run worker` en otra terminal →
      subir `sample-data.csv` → `GET /uploads/:id` pasa a `COMPLETED` con `processedRows: 50`,
      `failedRows: 5` y `validationErrors` poblado. **Si esto no pasa, no se avanza a F5.**
- 📝 `feat(worker): procesamiento asíncrono de csv con idempotencia y estados`

---

## F5 — Frontend (55')

- [ ] **T041** 🔴 Tema oscuro único: tokens de spec §9 en `globals.css` (`@theme` de Tailwind v4),
      `<html className="dark">` fijo, sin toggle ni variantes `dark:` (Art. 11) — `frontend/src/app/`
- [ ] **T042** 🔴 shadcn init + componentes: `button`, `card`, `table`, `input`, `skeleton`, `sonner`
      — `frontend/src/shared/components/ui/`
- [ ] **T043** 🔴 `api-client.ts` (axios con `NEXT_PUBLIC_API_URL` + interceptor que desenvuelve `{ data }`
      y normaliza `{ error: { code, message } }`), `query-client.ts`, `queryKeys.ts`, `upload.types.ts`
      (espejo del contrato de spec §4) — `frontend/src/shared/lib/`, `features/document-processing/`
- [ ] **T044** 🔴 `Providers` (QueryClientProvider + Toaster) + `layout.tsx` con sidebar de 3 links
      — `frontend/src/app/`
- [ ] **T045** 🔴 Hooks React Query: `useUploads` (paginada), `useUpload` (**`refetchInterval` de 3s solo
      mientras `PENDING|PROCESSING`**, plan §5), `useUploadResults`, `useUploadStats`, `useCreateUpload`
      (mutation con `onUploadProgress`) — `features/document-processing/hooks/`
- [ ] **T046** [P] `StatusBadge` (4 colores de spec §9, fondo al 12% + punto), `EmptyState`, `ErrorState`,
      `TableSkeleton` — `features/.../components/`, `shared/components/`
- [ ] **T047** 🔴 `/uploads/new`: dropzone drag&drop + selector, valida `.csv` y tamaño en cliente,
      barra de progreso real, redirección a `/uploads/{id}` al recibir 201
- [ ] **T048** 🔴 `/uploads`: tabla paginada de 10, badges, fecha formateada, link a detalle, vacío y error
- [ ] **T049** 🔴 `/uploads/[id]`: polling, barra de progreso en PROCESSING, tabla de resultados en
      COMPLETED, mensaje de error + tabla de `validationErrors` en FAILED, botón volver;
      invalida `results` y `stats` al llegar a estado terminal
- [ ] **T050** 🔴 `/` dashboard: 4 tarjetas (total, completados, en proceso, fallidos) desde
      `/uploads/stats` + CTA a nueva carga
- [ ] **T051** ✅ **Checkpoint F5**: flujo completo en el navegador — subir → ver PROCESSING → polling
      se detiene en COMPLETED → resultados; verificar en la pestaña Network que el polling **para**
- 📝 `feat(frontend): dashboard, uploads y detalle con polling en tema oscuro`

---

## F6 — Tests (30')

- [ ] **T052** [P] Tests de handlers con repos y puertos fake (`CreateUpload`, `ProcessFile`,
      `GetUploadById` con 404) — `backend/tests/unit/application/`
- [ ] **T053** Tests de integración con `fastify.inject()` y drivers `local`+`memory`:
      201 al subir, 400 archivo no CSV, 404 id inexistente, paginación de la lista
      — `backend/tests/integration/`
- [ ] **T054** [P] E2E Playwright del flujo crítico (subir → COMPLETED → resultados)
      — `frontend/e2e/upload-flow.spec.ts`
- [ ] **T055** ✅ Gates: `npm run lint` + `npm test` + `npm run build` en **ambos** repos, en verde
- 📝 `test: unit, integración y e2e del flujo de procesamiento`

---

## F7 — Documentación y entrega (30')

- [ ] **T056** 🔴 `README.md`: descripción, requisitos, instalación paso a paso, arquitectura
      (capas + bounded context + patrones), decisiones técnicas con trade-offs, cómo probarlo,
      **limitaciones conocidas** (con razón y "qué haría con más tiempo") — raíz
- [ ] **T057** 🔴 `USO-DE-IA.md`: qué generé / qué corregí / qué aprendí / limitaciones / tiempos.
      Incluye el caso del `try/catch` del repo real que decidí **no** copiar (spec §10) — raíz
- [ ] **T058** [P] `docs/arquitectura-aws.md`: Mermaid con VPC + subnets, ALB, ECS API (2 tasks),
      ECS Worker (auto-scaling por `ApproximateNumberOfMessagesVisible`), RDS Multi-AZ, S3 con lifecycle,
      SQS + DLQ, CloudWatch, Secrets Manager
- [ ] **T059** [P] `docs/flujo-sistema.md`: diagrama de secuencia del flujo asíncrono
- [ ] **T060** [P] `docs/localstack.md`: S3, SQS, visibility timeout, long polling y DLQ explicados desde
      cero + comandos `awslocal` para inspeccionar la cola en vivo
- [ ] **T061** `Dockerfile` de backend (multi-stage) y de frontend; `.dockerignore`
- [ ] **T062** ✅ **Verificación final desde cero**: `git clone` limpio → seguir el README al pie de la
      letra → sistema funcionando. Es la prueba de que las instrucciones no mienten.
- 📝 `docs: readme, uso de ia, diagramas aws y guía de localstack`

---

## Notas de ejecución

- **Un commit por fase** (los 8 puntos 📝). Mensajes en Conventional Commits, sin mención a IA (Art. 10).
- `USO-DE-IA.md` se va llenando **al cerrar cada fase**, no al final: es el bonus mejor pagado (+5)
  y escrito a posteriori se nota.
- Si el reloj aprieta, el orden de recorte es: **T061 → T054 → T053 → CommandBus (T025, inyección
  directa) → T058**. Nunca se recorta F4.
- Cada recorte se anota en "Limitaciones conocidas" del README con razón y plan (Art. 9).
