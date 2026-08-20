import convict from 'convict';
import { config as loadDotEnv } from 'dotenv';

import { IConvictProps } from './IConvictProps';

// Unico punto del sistema que lee process.env (Art. 8 de la constitucion).
// En test se prioriza .env.test para no apuntar a la base de desarrollo.
if (process.env.NODE_ENV === 'test') {
  loadDotEnv({ path: '.env.test' });
} else if (process.env.NODE_ENV !== 'production') {
  loadDotEnv();
}

export const convictConfig = convict<IConvictProps>({
  env: {
    doc: 'Entorno de ejecucion de la aplicacion.',
    format: ['development', 'test', 'staging', 'production'],
    env: 'NODE_ENV',
    default: 'development',
  },
  server: {
    port: {
      doc: 'Puerto HTTP del API.',
      format: 'port',
      env: 'PORT',
      default: 8000,
    },
    host: {
      doc: 'Host de bind del servidor.',
      format: String,
      env: 'HOST',
      default: '0.0.0.0',
    },
    cors: {
      origin: {
        doc: 'Origenes permitidos por CORS (separados por coma).',
        format: String,
        env: 'CORS_ORIGIN',
        default: 'http://localhost:3000',
      },
    },
    swagger: {
      enabled: {
        doc: 'Expone Swagger UI.',
        format: Boolean,
        env: 'SWAGGER_ENABLED',
        default: true,
      },
      routePrefix: {
        doc: 'Prefijo de ruta de Swagger UI.',
        format: String,
        env: 'SWAGGER_ROUTE_PREFIX',
        default: '/docs',
      },
    },
  },
  database: {
    url: {
      doc: 'Cadena de conexion de PostgreSQL.',
      format: String,
      env: 'DATABASE_URL',
      default: 'postgresql://postgres:postgres@localhost:5450/document_processing',
    },
  },
  storage: {
    driver: {
      doc: 'Driver de almacenamiento de archivos: s3 (LocalStack/AWS) o local (filesystem).',
      format: ['s3', 'local'],
      env: 'STORAGE_DRIVER',
      default: 's3',
    },
    localPath: {
      doc: 'Directorio base del driver local.',
      format: String,
      env: 'STORAGE_LOCAL_PATH',
      default: './storage',
    },
    s3Bucket: {
      doc: 'Bucket de S3 donde se guardan los CSV.',
      format: String,
      env: 'S3_BUCKET',
      default: 'carbonbox-uploads',
    },
  },
  queue: {
    driver: {
      doc: 'Driver de mensajeria: sqs (LocalStack/AWS) o memory (in-process).',
      format: ['sqs', 'memory'],
      env: 'QUEUE_DRIVER',
      default: 'sqs',
    },
    url: {
      doc: 'URL de la cola SQS de procesamiento.',
      format: String,
      env: 'SQS_QUEUE_URL',
      default: 'http://localhost:4566/000000000000/file-processing',
    },
  },
  aws: {
    region: {
      doc: 'Region de AWS.',
      format: String,
      env: 'AWS_REGION',
      default: 'us-east-1',
    },
    endpoint: {
      doc: 'Endpoint de AWS. Apunta a LocalStack en desarrollo; vacio usa el real.',
      format: String,
      env: 'AWS_ENDPOINT_URL',
      default: 'http://localhost:4566',
    },
    accessKeyId: {
      doc: 'Access key id. Con LocalStack cualquier valor es valido.',
      format: String,
      env: 'AWS_ACCESS_KEY_ID',
      default: 'test',
      sensitive: true,
    },
    secretAccessKey: {
      doc: 'Secret access key. Con LocalStack cualquier valor es valido.',
      format: String,
      env: 'AWS_SECRET_ACCESS_KEY',
      default: 'test',
      sensitive: true,
    },
  },
  upload: {
    maxBytes: {
      doc: 'Tamano maximo permitido del CSV en bytes.',
      format: 'nat',
      env: 'UPLOAD_MAX_BYTES',
      default: 5242880,
    },
    maxRows: {
      doc: 'Cantidad maxima de filas procesadas por archivo.',
      format: 'nat',
      env: 'UPLOAD_MAX_ROWS',
      default: 10000,
    },
  },
  worker: {
    pollWaitSeconds: {
      doc: 'Segundos de long polling contra SQS.',
      format: 'nat',
      env: 'WORKER_POLL_WAIT_SECONDS',
      default: 20,
    },
    batchSize: {
      doc: 'Mensajes solicitados por lote a SQS.',
      format: 'nat',
      env: 'WORKER_BATCH_SIZE',
      default: 10,
    },
    insertChunkSize: {
      doc: 'Filas insertadas por lote en la base de datos.',
      format: 'nat',
      env: 'WORKER_INSERT_CHUNK_SIZE',
      default: 500,
    },
    maxValidationErrorsStored: {
      doc: 'Maximo de errores de validacion persistidos por upload.',
      format: 'nat',
      env: 'WORKER_MAX_VALIDATION_ERRORS',
      default: 50,
    },
  },
  logging: {
    level: {
      doc: 'Nivel de log de pino.',
      format: String,
      env: 'LOG_LEVEL',
      default: 'info',
    },
  },
});

convictConfig.validate({ allowed: 'strict' });

export const config = convictConfig.getProperties();
