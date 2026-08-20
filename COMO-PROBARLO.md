# Como probar el sistema

Guia para evaluar la prueba en unos minutos. Empieza desde un repositorio recien clonado y
termina viendo el procesamiento asincrono en accion.

---

## 1. Requisitos

- **Node.js 22+** y npm 10+
- **Docker** corriendo

No hace falta cuenta de AWS ni credenciales: LocalStack emula S3 y SQS en local con el mismo
protocolo, y el codigo es el mismo que iria a AWS real. Ver `docs/localstack.md`.

---

## 2. Levantar el sistema (5 minutos)

```bash
# Infraestructura: PostgreSQL (5450) y LocalStack con S3 + SQS (4566)
docker compose up -d

# Backend
cd backend
npm install
cp .env.example .env
npm run prisma:migrate
```

Ahora tres terminales:

```bash
# Terminal 1 - API
cd backend && npm run dev          # http://localhost:8000  ·  Swagger en /docs

# Terminal 2 - Worker
cd backend && npm run worker

# Terminal 3 - Frontend
cd frontend && npm install && cp .env.local.example .env.local && npm run dev
```

Frontend en **http://localhost:3100**.

> **Puertos**: el frontend usa el 3100 y PostgreSQL el 5450 para no chocar con otros
> servicios habituales de una maquina de desarrollo (3000 y 5432).

### Comprobar que la infraestructura quedo lista

Al arrancar, `docker compose` crea solo el bucket y las colas:

```bash
docker exec dp_localstack awslocal s3 ls
# 2026-08-20 05:35:37 carbonbox-uploads

docker exec dp_localstack awslocal sqs list-queues
# .../file-processing  y  .../file-processing-dlq
```

---

## 3. La prueba rapida (2 minutos)

1. Abrir **http://localhost:3100** — el dashboard muestra los conteos por estado.
2. **Nueva carga** → arrastrar **`sample-data.csv`** (esta en la raiz del repositorio).
3. **Subir y procesar** → la app redirige sola al detalle de la carga.
4. En unos segundos el estado pasa a **COMPLETED**, sin recargar la pagina.

Lo que se debe ver:

| Dato | Valor esperado |
|---|---|
| Filas totales | **55** |
| Procesadas | **50** |
| Fallidas | **5** |
| Filas rechazadas | 5 filas con numero de linea, campo y motivo |
| Datos procesados | tabla paginada con las 50 filas validas |

El archivo trae **cinco filas invalidas a proposito**, una por cada tipo de error: cantidad
negativa, fecha inexistente, categoria vacia, unidad vacia y cantidad no numerica. Una fila
invalida no detiene el proceso: se cuenta aparte y se reporta con su motivo.

---

## 4. Ver que el procesamiento es realmente asincrono

El archivo de ejemplo se procesa en menos de un segundo, asi que el estado intermedio pasa
casi desapercibido. Para verlo con calma, **detener el worker antes de subir**:

```bash
# En la terminal del worker: Ctrl+C   (o desde otra terminal)
pkill -f FileProcessingWorker
```

Ahora subir `sample-data.csv` desde la UI. Va a pasar esto:

1. La API responde **igual de rapido** (unos 10 ms): solo guarda el archivo y encola el trabajo.
2. El detalle se queda en **PENDING**, con el mensaje "En cola, esperando al worker".
3. El mensaje esta esperando en la cola:

```bash
docker exec dp_localstack awslocal sqs get-queue-attributes \
  --queue-url http://localhost:4566/000000000000/file-processing \
  --attribute-names ApproximateNumberOfMessages
# ApproximateNumberOfMessages: "1"
```

4. Arrancar el worker de nuevo:

```bash
cd backend && npm run worker
```

5. **Sin tocar el navegador**, la pagina cambia sola a PROCESSING y luego a COMPLETED.

### Comprobar que el polling se detiene

Abrir **DevTools → Network** en la pagina de detalle mientras procesa:

- Mientras el estado es PENDING o PROCESSING: una peticion a `/uploads/{id}` **cada 3 segundos**.
- Al llegar a COMPLETED: se pide `/results` una vez y **no hay ninguna peticion mas**.

El intervalo se apaga solo al llegar a un estado terminal, no queda consultando para siempre.

---

## 5. Probar la API directamente

Swagger interactivo en **http://localhost:8000/docs** (permite subir el CSV desde el navegador).

```bash
# Subir
curl -F "file=@sample-data.csv" http://localhost:8000/api/v1/uploads

# Estado
curl http://localhost:8000/api/v1/uploads/<id>

# Resultados
curl "http://localhost:8000/api/v1/uploads/<id>/results?page=1&limit=10"

# Listado y resumen
curl "http://localhost:8000/api/v1/uploads?page=1&limit=10"
curl http://localhost:8000/api/v1/uploads/stats
```

### Casos de error

```bash
# Archivo que no es CSV -> 400 INVALID_FILE_TYPE
echo "hola" > /tmp/notas.txt
curl -F "file=@/tmp/notas.txt" http://localhost:8000/api/v1/uploads

# Id inexistente -> 404 UPLOAD_NOT_FOUND
curl http://localhost:8000/api/v1/uploads/no-existe

# Paginacion invalida -> 400 VALIDATION_ERROR
curl "http://localhost:8000/api/v1/uploads?page=0"

# Ruta inexistente -> 404 ROUTE_NOT_FOUND, con el mismo envelope de error
curl http://localhost:8000/api/v1/nope
```

Un CSV con la cabecera incorrecta o sin filas de datos termina en **FAILED** con el motivo
en `errorMessage`, visible en la UI.

---

## 6. Comprobar la idempotencia

SQS entrega **al menos una vez**: el mismo mensaje puede llegar dos veces. Republicarlo a
mano no debe duplicar nada.

```bash
# Con el id de una carga ya COMPLETED
ID=<id>

docker exec dp_localstack awslocal sqs send-message \
  --queue-url http://localhost:4566/000000000000/file-processing \
  --message-body "{\"uploadId\":\"$ID\",\"fileKey\":\"uploads/$ID/sample-data.csv\"}"

# Esperar unos segundos y volver a consultar
curl "http://localhost:8000/api/v1/uploads/$ID/results?page=1&limit=1"
# total sigue siendo 50, no 100
```

En el log del worker aparece `El upload ya estaba en estado terminal, no se reprocesa`.

---

## 7. Correr los tests

```bash
# Backend: 71 tests (unitarios + integracion)
cd backend && npm test

# Solo unitarios, sin base de datos
npm run test:unit

# Frontend: 4 specs end to end (requiere API, worker y frontend levantados)
cd ../frontend && npx playwright test

# Verlo clickear en un navegador real
npx playwright test --headed
```

La suite e2e comprueba antes de empezar que la API, el worker y el frontend esten
corriendo, y falla en un segundo diciendo cual falta en vez de esperar un timeout.

`npm test` prepara la base de datos de tests por su cuenta: la crea si no existe y aplica el
schema. Solo necesita el contenedor de PostgreSQL levantado.

---

## 8. Que mirar en el codigo

| Interes | Archivo |
|---|---|
| Aggregate root con las invariantes dentro | `backend/src/document-processing/domain/entities/Upload.ts` |
| Maquina de estados | `backend/src/document-processing/domain/value-objects/UploadStatus.ts` |
| Either | `backend/src/shared/domain/Either.ts` |
| Command handler de alta (orden storage -> DB -> cola) | `.../application/commands/handlers/CreateUploadCommandHandler.ts` |
| Idempotencia y estados del worker | `.../application/commands/handlers/ProcessFileCommandHandler.ts` |
| Parseo en streaming | `.../application/services/CsvParserService.ts` |
| Controller fino, sin try/catch | `.../presentation/controllers/CreateUploadController.ts` |
| Manejo central de errores | `backend/src/shared/infrastructure/http/ErrorHandler.ts` |
| Adaptadores conmutables por configuracion | `.../infrastructure/dependency-injection/DocumentProcessingModule.ts` |
| Polling que se detiene solo | `frontend/src/features/document-processing/hooks/useUpload.ts` |

Documentacion:

- **`README.md`** — arquitectura, decisiones tecnicas con sus trade-offs y **limitaciones conocidas**
- **`USO-DE-IA.md`** — que se genero con IA, que se corrigio y por que
- **`docs/arquitectura-aws.md`** — diagrama del despliegue en AWS
- **`docs/flujo-sistema.md`** — secuencia completa y maquina de estados
- **`docs/localstack.md`** — S3, SQS y LocalStack explicados desde cero

---

## 9. Si algo no arranca

| Sintoma | Causa probable | Solucion |
|---|---|---|
| `port is already allocated` al levantar Docker | Otro PostgreSQL en el 5450 | Cambiar el puerto en `docker-compose.yml` y en `DATABASE_URL` |
| La API no conecta a la base | Los contenedores todavia arrancando | `docker compose ps` debe mostrar ambos como `healthy` |
| El upload se queda en PENDING para siempre | El worker no esta corriendo | `cd backend && npm run worker` |
| `awslocal: command not found` | Se ejecuto fuera del contenedor | Anteponer `docker exec dp_localstack` |
| El frontend no muestra datos | La API no esta levantada, o CORS | Verificar `curl http://localhost:8000/health` y `CORS_ORIGIN` en `backend/.env` |
| El navegador redirige a otra ruta en el 3100 | Service worker de otro proyecto en ese origen | DevTools → Application → Service Workers → Unregister |

### Sin Docker

El sistema corre igual sin LocalStack, con adaptadores en memoria y filesystem (necesita
PostgreSQL de alguna forma):

```bash
cd backend
STORAGE_DRIVER=local QUEUE_DRIVER=memory npm run dev
```

En este modo la cola vive dentro del proceso, asi que el worker corre junto a la API en vez
de como proceso independiente. Es el modo que usan los tests de integracion.
