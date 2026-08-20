# Plan técnico: Sistema de Procesamiento Asíncrono de Documentos

- **Spec**: ./spec.md · **Constitution**: ../../.sdd/constitution.md
- **Fecha**: 2026-08-20
- **Constitution check**: Art. 0 (orden de fases §12) · Art. 1–5 (§4, §5) · Art. 6 (§3.4) ·
  Art. 7 (tsconfig §2) · Art. 8 (§3.3) · Art. 9 (§10) · Art. 11 (§7) · Art. 12 (spec §10).

---

## 1. Stack y versiones (alineadas al repo real de CarbonBox)

### Backend
| Paquete | Versión | Por qué |
|---|---|---|
| `fastify` | ^5.5 | Misma major que producción |
| `@fastify/multipart` | ^10 | Subida de archivo |
| `@fastify/cors`, `@fastify/swagger`, `@fastify/swagger-ui` | ^11 / ^9 | CORS + `/docs` |
| `prisma` / `@prisma/client` | ^6.12 | Igual que producción |
| `awilix` | ^10 | DI, igual que producción |
| `convict` | ^6.2 | Config, igual que producción |
| `@aws-sdk/client-s3` / `client-sqs` | ^3 | LocalStack habla el mismo protocolo |
| `csv-parse` | ^5 | Streaming real (no carga el archivo en RAM) |
| `uuid` | ^11 | Ids de agregados |
| `dotenv` | ^16 | convict no lee `.env` por si solo; unico consumidor es `config/index.ts` |
| `pino` + `pino-pretty` | ^9 | Logging estructurado (producción usa winston; pino es nativo de Fastify y más simple aquí) |
| `typescript` ^5.8, `ts-node`, `tsx`, `jest` ^30 + `ts-jest`, `eslint`, `prettier` | — | Dev |

`tsconfig.json`: `strict: true`, `noUncheckedIndexedAccess: true`, `exactOptionalPropertyTypes: true`,
`target: ES2022`, `module: commonjs`, `outDir: build`, decorators OFF (no los usamos).

### Frontend
`next` 15.4 · `react` 19 · `@tanstack/react-query` ^5.84 · `axios` ^1.11 · `tailwindcss` ^4 ·
shadcn/ui (Radix) · `lucide-react` · `sonner` · `clsx` + `tailwind-merge` · `@playwright/test` ^1.59.

---

## 2. Estructura de repositorio

```
prueba-tecnica-carbonbox/
├── docker-compose.yml
├── docker/localstack/init-aws.sh      # crea bucket + colas al arrancar
├── backend/
├── frontend/
├── docs/
├── sample-data.csv
├── README.md
└── USO-DE-IA.md
```

---

## 3. Infraestructura local

### 3.1 `docker-compose.yml`
```yaml
services:
  postgres:
    image: postgres:15-alpine
    environment: { POSTGRES_DB: document_processing, POSTGRES_USER: postgres, POSTGRES_PASSWORD: postgres }
    ports: ["5450:5432"]   # 5432 y 5433-5440 ya estan ocupados por otros proyectos en la maquina
    volumes: [postgres_data:/var/lib/postgresql/data]
    healthcheck: { test: ["CMD-SHELL","pg_isready -U postgres"], interval: 5s, retries: 10 }

  localstack:
    image: localstack/localstack:3
    environment: { SERVICES: "s3,sqs", DEBUG: 0, AWS_DEFAULT_REGION: us-east-1 }
    ports: ["4566:4566"]
    volumes:
      - ./docker/localstack/init-aws.sh:/etc/localstack/init/ready.d/init-aws.sh
      - localstack_data:/var/lib/localstack
    healthcheck: { test: ["CMD","curl","-f","http://localhost:4566/_localstack/health"], interval: 5s, retries: 20 }
```

### 3.2 `docker/localstack/init-aws.sh` (se ejecuta solo cuando LocalStack está listo)
```bash
#!/bin/bash
awslocal s3 mb s3://carbonbox-uploads
awslocal sqs create-queue --queue-name file-processing-dlq
DLQ_ARN=$(awslocal sqs get-queue-attributes --queue-url http://localhost:4566/000000000000/file-processing-dlq \
  --attribute-names QueueArn --query 'Attributes.QueueArn' --output text)
awslocal sqs create-queue --queue-name file-processing --attributes \
  "{\"VisibilityTimeout\":\"60\",\"RedrivePolicy\":\"{\\\"deadLetterTargetArn\\\":\\\"$DLQ_ARN\\\",\\\"maxReceiveCount\\\":\\\"3\\\"}\"}"
```
> La DLQ se **crea** siempre (es gratis y sale en el diagrama). Consumirla/monitorearla queda como stretch.

### 3.3 Variables de entorno (`backend/.env.example`, cargadas por convict — Art. 8)
```
NODE_ENV=development
PORT=8000
CORS_ORIGIN=http://localhost:3000
DATABASE_URL=postgresql://postgres:postgres@localhost:5450/document_processing
STORAGE_DRIVER=s3           # s3 | local
QUEUE_DRIVER=sqs            # sqs | memory
AWS_REGION=us-east-1
AWS_ENDPOINT_URL=http://localhost:4566
AWS_ACCESS_KEY_ID=test
AWS_SECRET_ACCESS_KEY=test
S3_BUCKET=carbonbox-uploads
SQS_QUEUE_URL=http://localhost:4566/000000000000/file-processing
UPLOAD_MAX_BYTES=5242880
UPLOAD_MAX_ROWS=10000
WORKER_POLL_WAIT_SECONDS=20
WORKER_BATCH_SIZE=10
WORKER_INSERT_CHUNK_SIZE=500
LOG_LEVEL=info
```
`frontend/.env.local`: `NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1`

### 3.4 Adaptadores conmutables (Art. 6)
`STORAGE_DRIVER` / `QUEUE_DRIVER` deciden qué implementación registra el módulo DI.
Con `local`+`memory` el sistema corre **sin Docker de LocalStack** (archivos en `./storage/`,
cola en memoria; el worker corre in-process). Es el plan B de la demo y se documenta como tal.

### 3.5 Prisma schema (`backend/src/document-processing/infrastructure/persistence/models/schema.prisma`)
```prisma
model Upload {
  id               String    @id
  fileName         String
  fileUrl          String
  status           String    // PENDING | PROCESSING | COMPLETED | FAILED
  userId           String
  totalRows        Int?
  processedRows    Int?
  failedRows       Int?
  errorMessage     String?
  validationErrors Json?     // [{ rowNumber, field, reason }] — máx. 50, para mostrar en la UI
  createdAt        DateTime  @default(now())
  updatedAt        DateTime  @updatedAt
  activityData     ActivityData[]

  @@index([userId, createdAt])
  @@index([status])
}

model ActivityData {
  id        String   @id
  uploadId  String
  rowNumber Int
  category  String
  amount    Float
  unit      String
  date      DateTime
  createdAt DateTime @default(now())
  upload    Upload   @relation(fields: [uploadId], references: [id], onDelete: Cascade)

  @@unique([uploadId, rowNumber])   // ← clave de idempotencia del worker
  @@index([uploadId])
}
```
Cambios sobre el schema mínimo del enunciado: `rowNumber` + `@@unique([uploadId, rowNumber])`
(permite `createMany({ skipDuplicates: true })` → reprocesar un mensaje no duplica filas),
`validationErrors`, índices, y `onDelete: Cascade`. Justificado en el README.

---

## 4. Backend — árbol de archivos

```
backend/src/
├── main/
│   ├── index.ts                       # bootstrap API
│   └── App.ts                         # container → server → rutas → start
├── workers/
│   └── FileProcessingWorker.ts        # entrypoint `npm run worker`
├── config/
│   ├── IConvictProps.ts
│   └── index.ts                       # convict, única lectura de process.env
├── shared/
│   ├── domain/
│   │   ├── Either.ts                  # IEither, Left, Right
│   │   ├── AggregateRoot.ts
│   │   ├── ValueObject.ts
│   │   └── errors/
│   │       ├── DomainError.ts         # base: code, message, context, statusCode
│   │       └── ErrorCode.ts           # enum de códigos estables
│   ├── application/
│   │   ├── contracts/{ICommandHandler,IQueryHandler}.ts
│   │   ├── buses/{ICommandBus,IQueryBus,CommandBus,QueryBus}.ts   # Map<string,Handler>, ~40 líneas
│   │   └── services/contracts/ILogger.ts
│   └── infrastructure/
│       ├── http/
│       │   ├── contracts/{IHttpRequest,IHttpResponse}.ts
│       │   ├── BaseController.ts
│       │   ├── ErrorHandler.ts        # setErrorHandler central de Fastify (Art. 3)
│       │   └── swagger/SwaggerSchemas.ts   # successEnvelope, errorResponse, pagination
│       ├── messaging/contracts/{IMessagePublisher,IMessageConsumer}.ts
│       ├── storage/contracts/IFileStorage.ts
│       ├── logging/PinoLogger.ts
│       ├── server/FastifyServer.ts
│       └── dependency-injection/Container.ts
└── document-processing/
    ├── domain/
    │   ├── entities/{Upload,ActivityData}.ts
    │   ├── value-objects/{UploadStatus,FileName,Amount,ActivityDate,Category,Unit}.ts
    │   └── repositories/{IUploadRepository,IActivityDataRepository}.ts
    ├── application/
    │   ├── commands/
    │   │   ├── objects/{CreateUploadCommand,ProcessFileCommand}.ts
    │   │   ├── handlers/{CreateUploadCommandHandler,ProcessFileCommandHandler}.ts
    │   │   └── types/{CreateUploadInput,CreateUploadResult,ProcessFileInput,ProcessFileResult}.ts
    │   ├── queries/
    │   │   ├── objects/{GetUploadByIdQuery,ListUploadsQuery,GetUploadResultsQuery,GetUploadStatsQuery}.ts
    │   │   ├── handlers/  (4 handlers espejo)
    │   │   └── types/     (input/result de cada query)
    │   ├── services/
    │   │   ├── contracts/ICsvParserService.ts
    │   │   └── CsvParserService.ts         # streaming + validación fila a fila
    │   ├── dtos/{requests,responses}/      # tipos + mapper (NO clases con validate())
    │   └── exceptions/{UploadNotFoundError,InvalidFileError,FileProcessingError}.ts
    ├── infrastructure/
    │   ├── persistence/
    │   │   ├── models/schema.prisma
    │   │   ├── PrismaClientFactory.ts
    │   │   ├── mappers/{PrismaUploadMapper,PrismaActivityDataMapper}.ts
    │   │   └── repositories/{PrismaUploadRepository,PrismaActivityDataRepository}.ts
    │   ├── messaging/{SqsMessagePublisher,SqsMessageConsumer,InMemoryMessageQueue}.ts
    │   ├── storage/{S3FileStorage,LocalFileStorage}.ts
    │   └── dependency-injection/DocumentProcessingModule.ts
    └── presentation/
        ├── controllers/{CreateUpload,GetUploadById,ListUploads,GetUploadResults,GetUploadStats}Controller.ts
        └── routes/DocumentProcessingRoutes.ts
```

### 4.1 Contratos clave (firmas, no implementación)

```ts
// shared/domain/Either.ts
export interface IEither<L, R> {
  isLeft(): this is Left<L, R>;
  isRight(): this is Right<L, R>;
  readonly value: L | R;
}

// shared/domain/errors/DomainError.ts
export abstract class DomainError extends Error {
  abstract getMetadata(): { code: ErrorCode; message: string; statusCode: number; context?: Record<string, unknown> };
}

// shared/infrastructure/messaging/contracts/IMessagePublisher.ts
export interface IMessagePublisher { publish<T>(message: T): Promise<void>; }
export interface IMessageConsumer {
  consume(handler: (msg: FileProcessingMessage) => Promise<void>): Promise<void>;  // long-poll loop
  stop(): Promise<void>;
}

// shared/infrastructure/storage/contracts/IFileStorage.ts
export interface IFileStorage {
  save(key: string, content: Buffer | NodeJS.ReadableStream): Promise<string>;  // → url/uri
  getStream(key: string): Promise<NodeJS.ReadableStream>;
}
```

`UploadStatus` encapsula la máquina de estados: `canTransitionTo()` con
`PENDING → PROCESSING → COMPLETED | FAILED`, y estados terminales inmutables.
`Upload.markProcessing()/markCompleted()/markFailed()` devuelven `IEither<DomainError, void>` (Art. 4).

### 4.2 Flujo por endpoint

```
POST /api/v1/uploads
  Route(schema multipart) → CreateUploadController
    → CreateUploadCommand.create({ fileName, buffer, userId }) → CommandBus
      → CreateUploadCommandHandler:
          FileName.create()                  → Left → 400 INVALID_FILE_TYPE
          fileStorage.save(uploads/{id}/...) → fileUrl
          uploadRepository.save(Upload PENDING)
          messagePublisher.publish({ uploadId, fileKey })   ← SIEMPRE después de persistir
      → Right { id, fileName, status, createdAt } → 201 { data }

GET /uploads/:id | /uploads | /uploads/:id/results | /uploads/stats
  Route → Controller → Query → QueryBus → QueryHandler → repo → DTO → 200 { data, ... }
```
Errores: el controller mapea `Left` con `getMetadata().statusCode`; lo no contemplado sube al
`ErrorHandler` central → 500 `INTERNAL_ERROR` (Art. 3: cero try/catch en controllers).

### 4.3 Worker (`npm run worker`, proceso separado)

```
FileProcessingWorker
  1. Resuelve el MISMO container Awilix (mismos repos, mismo storage) — sin código duplicado
  2. messageConsumer.consume(handler)  → SQS long polling (WaitTimeSeconds=20, batch=10)
  3. Por mensaje → ProcessFileCommand → ProcessFileCommandHandler:
       a. upload = repo.findById(uploadId); si no existe o ya COMPLETED → ack y salir (idempotencia)
       b. upload.markProcessing() → save
       c. fileStorage.getStream(fileKey) → CsvParserService.parse(stream)
       d. por chunk de 500: validar filas, createMany({ skipDuplicates: true }), acumular contadores
       e. inválidas → validationErrors (máx. 50) + failedRows++
       f. processedRows>0 → markCompleted() | 0 válidas o error irrecuperable → markFailed(errorMessage)
  4. Éxito → deleteMessage. Excepción → NO borra: SQS reintenta al expirar visibility timeout;
     a los 3 intentos cae en la DLQ (RedrivePolicy)
  5. SIGTERM/SIGINT → stop() ordenado (termina el mensaje en curso, no toma más)
```

### 4.4 CSV — `CsvParserService`
`csv-parse` en modo stream con `columns: true`. Valida cabecera exacta
`category,amount,unit,date`; por fila construye los value objects y acumula
`{ rowNumber, field, reason }` en los `Left`. Corta en `UPLOAD_MAX_ROWS`.
Es una clase pura (sin IO) → 100% testeable unitariamente.

---

## 5. Frontend — árbol y decisiones

```
frontend/src/
├── app/
│   ├── layout.tsx                # <html class="dark"> + Providers + Sidebar
│   ├── globals.css               # tokens del tema oscuro (spec §9)
│   ├── page.tsx                  # Dashboard
│   └── uploads/
│       ├── page.tsx              # Lista paginada
│       ├── new/page.tsx          # Subida
│       └── [id]/page.tsx         # Detalle + polling
├── features/document-processing/
│   ├── api/{uploadsApi.ts,queryKeys.ts}          # axios + claves de cache
│   ├── hooks/{useUploads,useUpload,useUploadResults,useUploadStats,useCreateUpload}.ts
│   ├── components/{UploadForm,UploadDropzone,UploadList,UploadDetail,ProcessingStatus,ResultsTable,StatusBadge,StatsCards}.tsx
│   └── types/upload.types.ts     # espejo del contrato (spec §4)
└── shared/
    ├── components/{Sidebar,PageHeader,EmptyState,ErrorState,TableSkeleton}.tsx
    ├── components/ui/            # shadcn: button, card, table, badge, input, skeleton, sonner
    └── lib/{api-client.ts,query-client.ts,cn.ts}
```

**Polling (5 pts)** — en `useUpload(id)`:
```ts
refetchInterval: (query) => {
  const s = query.state.data?.status;
  return s === 'PENDING' || s === 'PROCESSING' ? 3000 : false;   // se detiene en estado terminal
}
```
Al pasar a `COMPLETED` se invalida `queryKeys.results(id)` y `queryKeys.stats()`.
`QueryClient`: `retry: 1`, `refetchOnWindowFocus: false`, `staleTime: 0` en el detalle.

**Tema (Art. 11)**: `<html className="dark">` fijo, tokens en `@theme` de Tailwind v4,
sin `next-themes`, sin toggle, sin variantes `dark:` en componentes.

**Subida**: `FormData` + axios con `onUploadProgress` → barra real; validación `.csv` y tamaño en
cliente antes de enviar; al recibir 201 → `router.push('/uploads/{id}')`.

---

## 6. Estrategia de verificación

| Nivel | Herramienta | Qué cubre |
|---|---|---|
| Unit | jest + ts-jest (backend) | Value objects (incluye transiciones inválidas de `UploadStatus`), `CsvParserService` con fixtures válido/inválido/vacío/cabecera mala, `Upload` aggregate, handlers con repos y puertos fake |
| Integración | jest + `fastify.inject()` | Los 5 endpoints contra Postgres de test con drivers `local`+`memory` (sin LocalStack → rápido y determinista): 201, 404, paginación, validación de archivo |
| E2E | Playwright (frontend) | 1 spec del flujo crítico: subir `sample-data.csv` → ver PROCESSING → polling → COMPLETED → tabla de resultados con conteo esperado |
| Manual | Chrome | 4 páginas, estados vacío/error, contraste del tema |

Gates antes de dar algo por hecho: `npm run lint` + `npm test` + `npm run build` en ambos repos.

---

## 7. Documentación a generar (spec §11)

- `README.md`: descripción, requisitos, instalación paso a paso, arquitectura (capas + bounded context),
  decisiones técnicas con trade-offs, cómo probarlo, **limitaciones conocidas**.
- `USO-DE-IA.md`: se escribe **durante** el desarrollo, no al final (bonus +5).
- `docs/arquitectura-aws.md`: Mermaid con VPC/subnets, ALB, ECS API (2 tasks) + ECS Worker
  (auto-scaling por `ApproximateNumberOfMessagesVisible`), RDS Multi-AZ, S3, SQS+DLQ, CloudWatch, Secrets Manager.
- `docs/flujo-sistema.md`: diagrama de secuencia del flujo asíncrono.
- `docs/localstack.md`: **explicación desde cero** de S3, SQS, visibility timeout, long polling, DLQ
  y qué hace LocalStack, con los comandos `awslocal` para inspeccionar la cola en vivo.
- `sample-data.csv`: 55 filas — 50 válidas + 5 inválidas a propósito (amount negativo, fecha mala,
  category vacía, unit vacía, columna faltante) para demostrar `failedRows` y `validationErrors`.

---

## 8. Riesgos y mitigaciones

| Riesgo | Mitigación |
|---|---|
| LocalStack tarda o falla en la demo | Drivers `local`+`memory` por env (Art. 6); documentado en el README |
| Worker reprocesa un mensaje (SQS es *at-least-once*) | `@@unique([uploadId, rowNumber])` + `skipDuplicates` + guard de estado terminal |
| Archivo grande agota memoria | Parseo en streaming + inserts por chunks + tope `UPLOAD_MAX_ROWS` |
| Mensaje publicado antes de que la fila exista → worker no encuentra el upload | Publicar **después** del commit; el worker ackea y loguea si no existe |
| Se agota el tiempo | Orden del §12 es innegociable; lo que se corta se documenta, no se oculta |
| Sobre-ingeniería que no corre | Camino feliz end-to-end antes de tests y pulido (Art. 0) |

---

## 9. Reuso de skills del workspace padre

Las skills `create-command-flow` / `create-query-flow` / `create-form` apuntan a
`carbonbox-frontend` (Awilix en el front, `@carbonbox/domain`, i18n, RBAC) → **no aplican** aquí.
Sirven como referencia de estilo, no como generadores. `sdd-implement` se usará adaptado:
ejecuta `tasks.md` sobre `prueba-tecnica-carbonbox/`, no sobre los repos del cliente.

---

## 10. Orden de ejecución (mapea 1:1 al presupuesto de spec §13)

```
F0  Setup: repos, tsconfig, eslint, docker-compose, LocalStack init, Prisma migrate   [30']
F1  Shared kernel + dominio: Either, DomainError, VOs, Upload, ActivityData, repos     [25']
F2  Infra: Prisma repos+mappers, S3/Local storage, SQS/Memory queue, módulo DI         [40']
F3  API: 5 endpoints CQRS + schemas Swagger + ErrorHandler central                     [40']
F4  Worker: consumer + CsvParserService + ProcessFileCommandHandler + estados          [40']
F5  Frontend: tema, layout, 4 páginas, React Query + polling                           [55']
F6  Tests: unit + integración + 1 e2e Playwright                                       [30']
F7  Docs: README, USO-DE-IA, diagramas, sample-data.csv                                [30']
```
Checkpoint de humo al terminar F4: `curl -F file=@sample-data.csv` → worker → `status COMPLETED`
por API. Si eso no pasa, **no se avanza a F5**.
