# S3, SQS y LocalStack explicados desde cero

Esta guia esta pensada para quien no ha trabajado con AWS. Explica **que hace cada pieza**,
**por que se usa aqui** y **como inspeccionarla en vivo** mientras el sistema corre.

## No hace falta una cuenta de AWS

LocalStack es un emulador que corre en un contenedor Docker y habla **el mismo protocolo HTTP**
que los servicios reales de AWS. El SDK no distingue: se le cambia el endpoint y listo.

```ts
new S3Client({
  region: 'us-east-1',
  endpoint: 'http://localhost:4566',   // en AWS real, esta linea no existe
  forcePathStyle: true,
  credentials: { accessKeyId: 'test', secretAccessKey: 'test' },  // literalmente "test"
});
```

Las credenciales `test`/`test` no se validan: no hay cuenta detras. El `000000000000` que
aparece en la URL de la cola es el numero de cuenta ficticio que usa LocalStack siempre.

El codigo de este proyecto migra a AWS real cambiando dos variables de entorno
(`AWS_ENDPOINT_URL` vacio y credenciales reales), sin tocar una linea de logica.

## S3: almacenamiento de objetos

Un bucket es un contenedor de archivos identificados por una **clave** (la ruta).
Aqui cada CSV se guarda como `uploads/{uploadId}/{fileName}`.

Por que no guardar el archivo en la base de datos: los CSV pueden pesar megas, la base se
usa para datos consultables y S3 cuesta centavos por gigabyte. Ademas el worker puede leer
el archivo **en streaming**, sin cargarlo entero en memoria.

```bash
# Listar el bucket
docker exec dp_localstack awslocal s3 ls s3://carbonbox-uploads --recursive

# Descargar un archivo subido
docker exec dp_localstack awslocal s3 cp s3://carbonbox-uploads/uploads/<id>/sample-data.csv -
```

## SQS: cola de mensajes

Una cola desacopla al que produce trabajo (la API) del que lo ejecuta (el worker).
La API responde en milisegundos porque solo deja un mensaje; el procesamiento ocurre despues.

Conceptos que importan en este proyecto:

| Concepto | Que significa | Valor aqui |
|---|---|---|
| **Long polling** | El consumidor pregunta y la cola espera hasta N segundos a que haya mensajes, en vez de responder vacio al instante | `WaitTimeSeconds: 20` |
| **Visibility timeout** | Al recibir un mensaje, queda invisible para otros consumidores durante N segundos. Si no se borra en ese plazo, vuelve a la cola | 60 s |
| **At-least-once** | La cola garantiza que el mensaje llega, pero puede llegar mas de una vez | Por eso el worker es idempotente |
| **maxReceiveCount** | Cuantas veces se reintenta un mensaje antes de apartarlo | 3 |
| **DLQ (dead letter queue)** | Cola donde terminan los mensajes que fallaron demasiadas veces, para inspeccionarlos sin bloquear la principal | `file-processing-dlq` |

El contrato de reintentos del worker: **el mensaje se borra solo si el procesamiento
termino**. Si el handler lanza una excepcion, no se borra; pasado el visibility timeout la
cola lo reentrega, y tras 3 recepciones cae en la DLQ. No hay que escribir logica de retry:
la cola ya la implementa.

## Inspeccionar la cola en vivo

```bash
# Cuantos mensajes hay esperando y cuantos estan siendo procesados
docker exec dp_localstack awslocal sqs get-queue-attributes \
  --queue-url http://localhost:4566/000000000000/file-processing \
  --attribute-names ApproximateNumberOfMessages ApproximateNumberOfMessagesNotVisible

# Ver la configuracion de reintentos
docker exec dp_localstack awslocal sqs get-queue-attributes \
  --queue-url http://localhost:4566/000000000000/file-processing \
  --attribute-names RedrivePolicy VisibilityTimeout

# Que hay en la DLQ
docker exec dp_localstack awslocal sqs receive-message \
  --queue-url http://localhost:4566/000000000000/file-processing-dlq

# Publicar un mensaje a mano (util para probar idempotencia)
docker exec dp_localstack awslocal sqs send-message \
  --queue-url http://localhost:4566/000000000000/file-processing \
  --message-body '{"uploadId":"<id>","fileKey":"uploads/<id>/sample-data.csv"}'
```

Ejercicio recomendado: deten el worker (`Ctrl+C`), sube un CSV y mira como
`ApproximateNumberOfMessages` pasa a 1 y el upload se queda en PENDING. Arranca el worker y
observa como el numero vuelve a 0 y la UI cambia sola a COMPLETED.

## Si Docker no esta disponible

El sistema arranca igual sin LocalStack, con adaptadores equivalentes en memoria y filesystem:

```bash
STORAGE_DRIVER=local QUEUE_DRIVER=memory npm run dev
```

Con `QUEUE_DRIVER=memory` la cola vive dentro del proceso, asi que el worker debe correr en
el mismo proceso que la API (es el modo que usan los tests de integracion). Con LocalStack,
API y worker son procesos independientes, como en produccion.
