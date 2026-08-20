# Sistema de Procesamiento Asincrono de Documentos

Prueba tecnica full stack para CarbonBox. Permite subir archivos CSV con datos de
actividad, procesarlos de forma asincrona mediante una cola de mensajes y consultar
los resultados desde una interfaz que se actualiza sola.

```
Usuario -> Frontend -> API -> S3 + PostgreSQL + SQS -> Worker -> PostgreSQL -> Frontend
```

La API responde en milisegundos porque solo persiste el archivo y encola el trabajo.
Un worker independiente consume la cola, parsea el CSV en streaming, valida fila a fila
y actualiza el estado. El frontend hace polling cada 3 segundos y lo detiene solo cuando
el procesamiento termina.

---

## Requisitos previos

- **Node.js 22+** y npm 10+
- **Docker** y Docker Compose (para PostgreSQL y LocalStack)
- No hace falta cuenta de AWS: LocalStack emula S3 y SQS en local. Ver `docs/localstack.md`.

---

## Instalacion y ejecucion

```bash
# 1. Levantar la infraestructura (PostgreSQL en 5450 y LocalStack en 4566)
docker compose up -d

# 2. Backend: dependencias, variables y migraciones
cd backend
npm install
cp .env.example .env
npm run prisma:migrate

# 3. API (terminal 1)
npm run dev                 # http://localhost:8000  ·  Swagger en /docs

# 4. Worker (terminal 2)
npm run worker

# 5. Frontend (terminal 3)
cd ../frontend
npm install
cp .env.local.example .env.local
npm run dev                 # http://localhost:3100
```

Al arrancar, `docker compose` ejecuta `docker/localstack/init-aws.sh`, que crea el bucket
`carbonbox-uploads`, la cola `file-processing` y su dead letter queue con
`maxReceiveCount: 3`. Comprobalo con:

```bash
docker exec dp_localstack awslocal s3 ls
docker exec dp_localstack awslocal sqs list-queues
```

> **Puertos**: PostgreSQL usa el **5450** y el frontend el **3100** para no chocar con otros
> servicios de la maquina de desarrollo. Ambos se cambian en `docker-compose.yml` y en
> `frontend/package.json`.

### Sin Docker

El sistema arranca igual con adaptadores locales, sin LocalStack (necesita PostgreSQL):

```bash
STORAGE_DRIVER=local QUEUE_DRIVER=memory npm run dev
```

Con `QUEUE_DRIVER=memory` la cola vive en el proceso, asi que el worker corre dentro de la
API en lugar de como proceso aparte.

---

## Como probarlo

> Guia paso a paso para evaluar el sistema, con los casos de error y como comprobar el
> asincronismo y la idempotencia: **[`COMO-PROBARLO.md`](./COMO-PROBARLO.md)**.

1. Abri http://localhost:3100 y entra a **Nueva carga**.
2. Arrastra `sample-data.csv` (en la raiz del repo): tiene **55 filas, 50 validas y 5 invalidas
   a proposito**, una por cada tipo de error.
3. Al subir, la app redirige al detalle y el estado empieza en **PENDING**.
4. Observa como pasa a **PROCESSING** con barra de progreso y luego a **COMPLETED**, sin recargar.
5. Al terminar veras la tabla de **50 filas procesadas** y las **5 rechazadas** con el motivo exacto.

Para ver el asincronismo con calma, deten el worker antes de subir: el upload se queda en
PENDING y el mensaje espera en la cola. Al arrancar el worker, la UI cambia sola.

Tambien por consola:

```bash
curl -F "file=@sample-data.csv" http://localhost:8000/api/v1/uploads
curl http://localhost:8000/api/v1/uploads/<id>
curl "http://localhost:8000/api/v1/uploads/<id>/results?page=1&limit=10"
```

---

## API

| Metodo | Ruta | Descripcion | Respuesta |
|---|---|---|---|
| POST | `/api/v1/uploads` | Sube un CSV (multipart, campo `file`) | 201 `{ data: { id, fileName, status, createdAt } }` |
| GET | `/api/v1/uploads/:id` | Estado del procesamiento | 200 `{ data: { ..., totalRows, processedRows, failedRows, errorMessage, validationErrors } }` |
| GET | `/api/v1/uploads` | Listado paginado | 200 `{ data: [...], total, page, limit }` |
| GET | `/api/v1/uploads/:id/results` | Filas procesadas | 200 `{ data: [...], total, page, limit }` |
| GET | `/api/v1/uploads/stats` | Conteos por estado (dashboard) | 200 `{ data: { total, pending, processing, completed, failed } }` |

Errores: `{ error: { code, message, context? } }` con codigos estables
(`UPLOAD_NOT_FOUND`, `INVALID_FILE_TYPE`, `FILE_TOO_LARGE`, `EMPTY_FILE`, `MISSING_FILE`,
`VALIDATION_ERROR`, `ROUTE_NOT_FOUND`, `INTERNAL_ERROR`).

Documentacion interactiva en **http://localhost:8000/docs** (generada desde los mismos
schemas que validan las peticiones, por lo que no puede desincronizarse del contrato).

### Formato del CSV

```csv
category,amount,unit,date
Electricity,150.5,kWh,2024-01-15
Natural Gas,75.2,m3,2024-01-16
```

Las cuatro columnas son obligatorias, `amount` debe ser un numero mayor a cero y `date`
debe cumplir `YYYY-MM-DD`. Una fila invalida no detiene el proceso: se cuenta en
`failedRows` y su motivo aparece en `validationErrors`.

---

## Arquitectura

### Diagramas

- `docs/flujo-sistema.md` — secuencia completa y maquina de estados del agregado.
- `docs/arquitectura-aws.md` — despliegue en AWS (VPC, ALB, ECS, RDS, S3, SQS + DLQ, CloudWatch).
- `docs/localstack.md` — S3, SQS y LocalStack explicados desde cero.
- [`backend/README.md`](./backend/README.md) y [`frontend/README.md`](./frontend/README.md) —
  stack, comandos y puntos destacados de cada proyecto.

### Bounded context

Uno solo: `document-processing`. Dentro, las cuatro capas de Clean Architecture con las
flechas apuntando hacia adentro:

```
presentation ──> application ──> domain <── infrastructure
```

- **domain**: `Upload` (aggregate root), `ActivityData`, value objects (`UploadStatus`,
  `FileName`, `Amount`, `ActivityDate`, `Category`, `Unit`) e interfaces de repositorio.
  No importa Prisma, ni Fastify, ni el SDK de AWS.
- **application**: commands, queries, handlers y `CsvParserService`. Todo handler devuelve
  `Either<DomainError, Result>`.
- **infrastructure**: repositorios Prisma con mappers explicitos, adaptadores de S3 y SQS,
  y el modulo de inyeccion de dependencias.
- **presentation**: controllers finos y rutas con su JSON Schema.

### Patrones

| Patron | Como se aplica |
|---|---|
| **DDD** | Las invariantes viven en el agregado: solo `Upload` decide si una transicion de estado es legal, y rechaza completarse sin filas validas |
| **CQRS** | `CreateUploadCommand` y `ProcessFileCommand` para escritura; cuatro queries para lectura, con buses separados |
| **Either** | Ningun handler lanza excepciones: devuelven `Left` o `Right`. Los controllers no llevan try/catch |
| **Repository** | Interfaces en `domain/`, implementaciones Prisma en `infrastructure/`, mappers en el medio |
| **Dependency Injection** | Contenedor Awilix; los adaptadores de storage y cola se eligen por variable de entorno |
| **Ports & Adapters** | `IFileStorage` e `IMessagePublisher/Consumer` tienen dos implementaciones cada uno: AWS y local |

### Decisiones tecnicas

**El mensaje se publica despues de persistir.** Si se publicara antes, el worker podria
tomar el mensaje antes de que exista la fila en la base. Al reves, el peor caso es un upload
en PENDING que nunca se encola, que es recuperable.

**El worker reutiliza el contenedor de la API.** No duplica repositorios ni logica: resuelve
el mismo `ProcessFileCommandHandler`. Es la prueba practica de que la inyeccion esta bien hecha.

**Idempotencia en tres capas.** SQS entrega al menos una vez, asi que: (1) el guard de estado
terminal descarta reprocesos, (2) `@@unique([uploadId, rowNumber])` con `skipDuplicates` evita
duplicar filas, (3) el conteo final se lee de la base. Verificado: republicar el mensaje de un
upload completado deja la base igual, con 50 filas y no 100.

**Reintentos delegados en la cola.** No hay logica de retry propia: si el handler lanza, el
mensaje no se borra, SQS lo reentrega al vencer el visibility timeout y tras 3 recepciones cae
en la DLQ. Cuando el fallo ya quedo registrado en el agregado (por ejemplo, un CSV con cabecera
invalida), el mensaje se ackea: reintentarlo daria el mismo resultado.

**Streaming de punta a punta.** El CSV se parsea con `csv-parse` en modo stream y se inserta en
lotes de 500 filas, con tope de 10.000. Nunca se carga el archivo entero en memoria.

**Adaptadores conmutables.** `STORAGE_DRIVER` y `QUEUE_DRIVER` deciden si se usa AWS o el
equivalente local. El mismo codigo corre contra LocalStack o contra AWS real cambiando el
endpoint.

### Trade-offs considerados

| Decision | Alternativa descartada | Por que |
|---|---|---|
| LocalStack real | Mock de cola en un array | El enunciado lo permite, pero el codigo contra el SDK real es el que migra a produccion sin cambios. El mock quedo igualmente disponible como plan B |
| Buses CQRS minimos (`Map`) | Registries con auto-discovery, como el backend de produccion | Con un bounded context, la maquinaria de discovery es indireccion sin beneficio |
| Pasada previa para contar filas | Dejar `totalRows` en null hasta el final | Cuesta una lectura extra del archivo (maximo 5 MB) y a cambio la UI tiene barra de progreso real |
| DTOs como tipos + mapper | Clases DTO con `validate()` que lanza | La validacion ya la hacen el JSON Schema de la ruta y los value objects; una tercera capa seria ruido |
| Un solo tema oscuro | Light/dark con toggle | Menos superficie de UI, menos bugs de contraste y una estetica coherente |

---

## Tests

```bash
cd backend
npm test                 # 71 tests: unitarios + integracion
npm run test:unit        # solo unitarios, sin base de datos
npm run test:integration # solo integracion

cd ../frontend
npm run test:e2e         # 4 specs de Playwright (requiere el sistema levantado)
```

`npm test` prepara solo la base de datos de tests: crea `document_processing_test` si no
existe, aplica el schema y copia `.env.test` desde la plantilla. Solo necesita el contenedor
de PostgreSQL levantado.

- **Unitarios**: value objects, maquina de estados del agregado, `CsvParserService` con
  fixtures de todos los casos borde, y handlers con repositorios y puertos fake.
- **Integracion**: los 5 endpoints con `fastify.inject()` contra una base de datos de test,
  usando los drivers `local` + `memory` para que la suite sea rapida y determinista.
- **E2E**: flujo critico completo en navegador (subir, esperar el polling, ver resultados),
  rechazo de archivos no CSV, listado y dashboard.

---

## Estructura del proyecto

```
prueba-tecnica-carbonbox/
├── backend/            # Node + TypeScript + Fastify + Prisma + Awilix  (README propio)
│   ├── src/
│   │   ├── main/                    # bootstrap y composition root
│   │   ├── workers/                 # worker de procesamiento
│   │   ├── config/                  # convict, unico lugar que lee process.env
│   │   ├── shared/                  # Either, errores, buses, http, DI
│   │   └── document-processing/     # el bounded context
│   └── tests/                       # unit + integration
├── frontend/           # Next.js 15 App Router + React Query + Tailwind  (README propio)
│   ├── src/app/                     # rutas
│   ├── src/features/document-processing/
│   └── e2e/                         # Playwright
├── docs/               # diagramas y guias
├── docker-compose.yml
├── sample-data.csv
└── USO-DE-IA.md
```

---

## Limitaciones conocidas

Lo que no se implemento, por que, y que haria con mas tiempo.

### Concurrencia entre workers
`PrismaUploadRepository.save()` hace un upsert con el snapshot completo del agregado, sin
bloqueo optimista. Con dos workers procesando el mismo mensaje a la vez, existe una ventana
de milisegundos en la que uno puede pisar el estado del otro (por ejemplo, sobrescribir un
COMPLETED con un PROCESSING antes de recomponerlo).
**Los datos no se corrompen** — la unicidad `(uploadId, rowNumber)` lo impide, y se probo con
dos workers en paralelo sobre 10.000 filas sin duplicados —, pero el estado del agregado puede
oscilar un instante.
**Con mas tiempo**: columna `version` con bloqueo optimista y `updateMany` condicionado al
estado esperado.

### Uploads huerfanos en PROCESSING
Si el worker muere a mitad de un archivo, el upload queda en PROCESSING para siempre: la
maquina de estados no permite `PROCESSING -> PROCESSING`, asi que un reintento se rechaza y el
frontend sigue haciendo polling.
**Con mas tiempo**: un job que marque como FAILED los uploads en PROCESSING con mas de N minutos
sin cambios, y la alarma de CloudWatch correspondiente.

### Resiliencia del consumidor
Si `ReceiveMessage` falla (un corte de red contra SQS), la excepcion sube y el proceso termina.
En ECS la task se reinicia sola; en local hay que levantarlo a mano.
**Con mas tiempo**: reintento con backoff exponencial dentro del loop de recepcion.

### Apagado del worker
`stop()` marca la bandera y el proceso sale; no espera a que termine el mensaje en curso.
**Con mas tiempo**: esperar a que el handler en vuelo resuelva antes de salir, con un timeout.

### Compensacion si falla la publicacion
Si `publish()` fallara despues de guardar el archivo y la fila, el upload quedaria en PENDING
sin nadie que lo encole, y el objeto en S3 quedaria huerfano.
**Con mas tiempo**: patron outbox, o un job que reencole los PENDING antiguos.

### Otras
- **Sin autenticacion**: `userId` fijo `"user-123"`, como permite el enunciado. La estructura
  ya lo contempla (el repositorio filtra por usuario), solo falta el middleware.
- **Tope de 10.000 filas por archivo**: al superarlo el resto se descarta, pero **no en
  silencio**: queda registrado en `validationErrors` y en el log.
- **`fileStorage.save()` recibe un Buffer**, no un stream: con el limite de 5 MB es aceptable,
  pero implica cargar el archivo en memoria durante la subida.
- **Sin borrado de archivos en S3**: no hay endpoint de eliminacion; en produccion lo resuelve
  la lifecycle policy del bucket.

---

## Uso de IA

Ver `USO-DE-IA.md`: que se genero con IA, que se corrigio, que se aprendio y donde la IA se
quedo corta.
