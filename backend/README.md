# Backend — Sistema de Procesamiento Asincrono de Documentos

API REST y worker de procesamiento asincrono. Node.js + TypeScript sobre Clean Architecture,
DDD y CQRS, con un unico bounded context: `document-processing`.

Ver el [README principal](../README.md) para el contexto completo y
[COMO-PROBARLO.md](../COMO-PROBARLO.md) para la guia de evaluacion.

---

## Stack

| Pieza | Tecnologia | Por que |
|---|---|---|
| Runtime | Node.js 22 + TypeScript 5.8 | `strict`, `noUncheckedIndexedAccess` y `exactOptionalPropertyTypes` activos |
| HTTP | Fastify 5 | Schemas JSON que validan y documentan con la misma fuente |
| ORM | Prisma 6 | Migraciones versionadas y cliente tipado |
| Base de datos | PostgreSQL 15 | Una sola: hay un solo bounded context |
| Inyeccion de dependencias | Awilix 10 | Mismo contenedor para API y worker |
| Configuracion | Convict 6 | Unico punto que lee `process.env`, con validacion de tipos |
| Mensajeria | AWS SQS (SDK v3) | LocalStack en desarrollo, AWS real en produccion |
| Almacenamiento | AWS S3 (SDK v3) | Idem |
| Parseo CSV | csv-parse 5 | Streaming: no carga el archivo en memoria |
| Logging | Pino 9 | Estructurado en JSON |
| Tests | Jest 30 + ts-jest | Unitarios y de integracion con `fastify.inject()` |

---

## Comandos

```bash
npm install
cp .env.example .env
npm run prisma:migrate      # crea la base y aplica migraciones

npm run dev                 # API en http://localhost:8000 (Swagger en /docs)
npm run worker              # worker de procesamiento, proceso aparte

npm run build               # compila a ./build y genera el cliente Prisma
npm start                   # API compilada
npm run start:worker        # worker compilado

npm run lint                # eslint
npm run lint:fix
npm test                    # 71 tests: prepara la base de test y corre todo
npm run test:unit           # solo unitarios, sin base de datos
npm run test:integration    # solo integracion

npm run prisma:studio       # explorador de la base
npm run prisma:reset        # destructivo: borra y recrea la base local
```

Requiere `docker compose up -d` desde la raiz (PostgreSQL en 5450, LocalStack en 4566).

---

## Estructura

```
src/
├── main/
│   ├── index.ts                  # arranque de la API
│   └── App.ts                    # composition root: contenedor, buses y rutas
├── workers/
│   └── FileProcessingWorker.ts   # consumidor de la cola (npm run worker)
├── config/
│   ├── IConvictProps.ts          # forma tipada de toda la configuracion
│   └── index.ts                  # unico lugar que lee process.env
├── shared/                       # kernel compartido, sin logica de negocio
│   ├── domain/                   # Either, AggregateRoot, ValueObject, DomainError
│   ├── application/              # contratos de handler, CommandBus y QueryBus
│   ├── infrastructure/           # http, server, logging, DI, puertos de storage y cola
│   └── presentation/             # BaseController
└── document-processing/          # el bounded context
    ├── domain/                   # entidades, value objects, interfaces de repositorio
    ├── application/              # commands, queries, handlers, CsvParserService
    ├── infrastructure/           # Prisma, S3, SQS y el modulo de DI
    └── presentation/             # controllers y rutas
```

Regla de dependencias: `presentation -> application -> domain`, e
`infrastructure -> application/domain`. **`domain/` no importa nada externo**: ni Prisma,
ni Fastify, ni el SDK de AWS.

---

## Cosas a destacar

### El worker reutiliza el contenedor de la API
`FileProcessingWorker` llama a `App.buildContainer()` y resuelve el mismo
`ProcessFileCommandHandler`, los mismos repositorios y el mismo storage que usa la API.
No hay una linea de logica duplicada entre ambos procesos.

### Adaptadores intercambiables por configuracion
`STORAGE_DRIVER` (`s3` | `local`) y `QUEUE_DRIVER` (`sqs` | `memory`) deciden que
implementacion registra el modulo de DI. El codigo de negocio solo conoce las interfaces
`IFileStorage` e `IMessagePublisher`/`IMessageConsumer`. Consecuencias practicas: el sistema
corre sin Docker, y los tests de integracion no necesitan LocalStack.

### Idempotencia en tres capas
SQS entrega **al menos una vez**, asi que reprocesar un mensaje no puede duplicar datos:

1. Guard de estado terminal en el handler: si el upload ya esta COMPLETED o FAILED, no escribe.
2. `@@unique([uploadId, rowNumber])` + `createMany({ skipDuplicates: true })`.
3. El conteo final se lee de la base con `countByUploadId()`, no del contador en memoria.

Comprobado: republicar el mensaje de una carga completada deja 50 filas, no 100.

### Los reintentos los hace la cola, no el codigo
No hay logica de retry propia. Si el handler lanza, el mensaje **no se borra**: SQS lo
reentrega al vencer el visibility timeout y tras 3 recepciones cae en la DLQ. Cuando el fallo
ya quedo registrado en el agregado (por ejemplo, cabecera invalida), el mensaje se ackea:
reintentar daria el mismo resultado.

### Either sin try/catch en controllers
Todo handler devuelve `IEither<DomainError, T>`. Los controllers traducen el `Left` a
respuesta HTTP y no atrapan nada: lo inesperado sube al `ErrorHandler` central de Fastify.
El unico `try/catch` del dominio de aplicacion esta en `ProcessFileCommandHandler`, envolviendo
el borde de infraestructura (S3 y el parser) para traducirlo a un estado de dominio coherente.

`IEither` es una **union discriminada** (`Left<L,R> | Right<L,R>`), no una interfaz: asi
TypeScript estrecha el tipo tras `isLeft()` y el proyecto no necesita un solo cast.

### Las invariantes viven en el agregado
`Upload` es el unico que decide si una transicion de estado es legal
(`PENDING -> PROCESSING -> COMPLETED | FAILED`), rechaza completarse sin ninguna fila valida
y no expone setters. `toPrimitives()` devuelve copias: `readonly` en TypeScript no protege
en runtime.

### OpenAPI como efecto del contrato
Cada ruta declara su `schema` JSON por status code. Eso valida las peticiones **y** genera la
especificacion de `/docs`: no existe forma de que la documentacion se desincronice.

### Streaming de punta a punta
`CsvParserService` es una clase pura sin IO: recibe un stream y entrega lotes ya clasificados.
Se inserta de a 500 filas con tope de 10.000. Si el archivo supera el tope, **no se descarta
en silencio**: queda registrado en `validationErrors` y en el log.

---

## Variables de entorno

Todas viven en `.env` (plantilla en `.env.example`) y se leen solo desde `config/`.

| Variable | Por defecto | Para que |
|---|---|---|
| `PORT` | `8000` | Puerto de la API |
| `CORS_ORIGIN` | `http://localhost:3100,...` | Origenes permitidos |
| `DATABASE_URL` | `...localhost:5450/document_processing` | PostgreSQL |
| `STORAGE_DRIVER` | `s3` | `s3` (LocalStack/AWS) o `local` (filesystem) |
| `QUEUE_DRIVER` | `sqs` | `sqs` (LocalStack/AWS) o `memory` (in-process) |
| `AWS_ENDPOINT_URL` | `http://localhost:4566` | Vacio = AWS real |
| `S3_BUCKET` / `SQS_QUEUE_URL` | `carbonbox-uploads` / cola local | Recursos |
| `UPLOAD_MAX_BYTES` / `UPLOAD_MAX_ROWS` | `5242880` / `10000` | Limites de archivo |
| `WORKER_POLL_WAIT_SECONDS` | `20` | Long polling de SQS |
| `WORKER_BATCH_SIZE` | `10` | Mensajes por lote |
| `WORKER_INSERT_CHUNK_SIZE` | `500` | Filas por insercion |
| `LOG_LEVEL` | `info` | Nivel de pino |

`.env.test` (plantilla `.env.test.example`) apunta a una base separada y usa los drivers
`local` + `memory`, para que la suite sea rapida y no toque datos de desarrollo.

---

## Tests

```
tests/
├── unit/
│   ├── domain/       # value objects, maquina de estados y agregado Upload
│   ├── services/     # CsvParserService con fixtures de todos los casos borde
│   └── application/  # handlers con repositorios y puertos fake
└── integration/      # los 5 endpoints con fastify.inject() contra la base de test
```

`npm test` crea la base `document_processing_test` si no existe, aplica el schema y corre
las 7 suites. Solo necesita el contenedor de PostgreSQL levantado.

---

## Docker

Un solo `Dockerfile` multi-stage sirve para los dos servicios de ECS; el comando decide el rol:

```bash
docker build -t document-processing-backend .
docker run -p 8000:8000 --env-file .env document-processing-backend                                 # API
docker run --env-file .env document-processing-backend node build/workers/FileProcessingWorker.js   # worker
```
