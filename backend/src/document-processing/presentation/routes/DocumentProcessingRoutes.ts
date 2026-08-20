import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

import { AppContainer } from '../../../shared/infrastructure/dependency-injection/Container';
import { CreateUploadController } from '../controllers/CreateUploadController';
import { GetUploadByIdController } from '../controllers/GetUploadByIdController';
import { GetUploadResultsController } from '../controllers/GetUploadResultsController';
import { GetUploadStatsController } from '../controllers/GetUploadStatsController';
import { ListUploadsController } from '../controllers/ListUploadsController';
import {
  activityDataSchema,
  createUploadResultSchema,
  errorResponseSchema,
  paginatedEnvelopeSchema,
  paginationQuerySchema,
  successEnvelopeSchema,
  uploadIdParamSchema,
  uploadStatsSchema,
  uploadSummarySchema,
} from '../../../shared/infrastructure/http/swagger/SwaggerSchemas';

const TAG = 'Document Processing - Uploads';

type PaginationQuery = {
  readonly page?: number;
  readonly limit?: number;
};

type UploadIdParams = {
  readonly id: string;
};

/**
 * Definicion declarativa de las rutas del contexto. Cada una lleva su `schema`,
 * que es a la vez validacion en runtime y fuente de la especificacion OpenAPI.
 */
export class DocumentProcessingRoutes {
  private constructor() {}

  public static create(): DocumentProcessingRoutes {
    return new DocumentProcessingRoutes();
  }

  public register(server: FastifyInstance, container: AppContainer): void {
    const createUploadController = container.resolve<CreateUploadController>('createUploadController');
    const getUploadByIdController = container.resolve<GetUploadByIdController>('getUploadByIdController');
    const listUploadsController = container.resolve<ListUploadsController>('listUploadsController');
    const getUploadResultsController = container.resolve<GetUploadResultsController>('getUploadResultsController');
    const getUploadStatsController = container.resolve<GetUploadStatsController>('getUploadStatsController');

    server.post(
      '/api/v1/uploads',
      {
        // El body multipart lo consume request.file(), no el parser de Fastify:
        // el schema de abajo existe solo para documentar el endpoint en Swagger,
        // asi que se desactiva la validacion de esta ruta (no tiene params ni query).
        validatorCompiler: () => () => true,
        schema: {
          tags: [TAG],
          summary: 'Subir un archivo CSV',
          description:
            'Recibe un CSV por multipart, lo guarda en el storage, crea el upload en PENDING y encola su procesamiento asincrono.',
          consumes: ['multipart/form-data'],
          // Sin este body, Swagger UI no muestra el selector de archivo y el
          // endpoint principal no se puede probar desde /docs.
          body: {
            type: 'object',
            required: ['file'],
            properties: {
              file: { type: 'string', format: 'binary', description: 'Archivo CSV a procesar' },
            },
          },
          response: {
            201: successEnvelopeSchema(createUploadResultSchema),
            400: errorResponseSchema,
            500: errorResponseSchema,
          },
        },
      },
      async (request: FastifyRequest, reply: FastifyReply) => {
        const file = await request.file();
        const response = await createUploadController.handle(file);

        return reply.status(response.statusCode).send(response.body);
      },
    );

    server.get(
      '/api/v1/uploads',
      {
        schema: {
          tags: [TAG],
          summary: 'Listar uploads paginados',
          querystring: paginationQuerySchema,
          response: {
            200: paginatedEnvelopeSchema(uploadSummarySchema),
            400: errorResponseSchema,
            500: errorResponseSchema,
          },
        },
      },
      async (request: FastifyRequest<{ Querystring: PaginationQuery }>, reply: FastifyReply) => {
        const response = await listUploadsController.handle({
          page: request.query.page ?? 1,
          limit: request.query.limit ?? 10,
        });

        return reply.status(response.statusCode).send(response.body);
      },
    );

    server.get(
      '/api/v1/uploads/stats',
      {
        schema: {
          tags: [TAG],
          summary: 'Resumen de uploads por estado',
          description: 'Alimenta el dashboard. Cuenta agrupada en la base de datos, no en memoria.',
          response: {
            200: successEnvelopeSchema(uploadStatsSchema),
            500: errorResponseSchema,
          },
        },
      },
      async (_request: FastifyRequest, reply: FastifyReply) => {
        const response = await getUploadStatsController.handle();

        return reply.status(response.statusCode).send(response.body);
      },
    );

    server.get(
      '/api/v1/uploads/:id',
      {
        schema: {
          tags: [TAG],
          summary: 'Estado de un upload',
          params: uploadIdParamSchema,
          response: {
            200: successEnvelopeSchema(uploadSummarySchema),
            404: errorResponseSchema,
            500: errorResponseSchema,
          },
        },
      },
      async (request: FastifyRequest<{ Params: UploadIdParams }>, reply: FastifyReply) => {
        const response = await getUploadByIdController.handle(request.params.id);

        return reply.status(response.statusCode).send(response.body);
      },
    );

    server.get(
      '/api/v1/uploads/:id/results',
      {
        schema: {
          tags: [TAG],
          summary: 'Filas procesadas de un upload',
          params: uploadIdParamSchema,
          querystring: {
            type: 'object',
            properties: {
              page: { type: 'integer', minimum: 1, default: 1 },
              limit: { type: 'integer', minimum: 1, maximum: 500, default: 50 },
            },
          },
          response: {
            200: paginatedEnvelopeSchema(activityDataSchema),
            400: errorResponseSchema,
            404: errorResponseSchema,
            500: errorResponseSchema,
          },
        },
      },
      async (
        request: FastifyRequest<{ Params: UploadIdParams; Querystring: PaginationQuery }>,
        reply: FastifyReply,
      ) => {
        const response = await getUploadResultsController.handle({
          uploadId: request.params.id,
          page: request.query.page ?? 1,
          limit: request.query.limit ?? 50,
        });

        return reply.status(response.statusCode).send(response.body);
      },
    );
  }
}
