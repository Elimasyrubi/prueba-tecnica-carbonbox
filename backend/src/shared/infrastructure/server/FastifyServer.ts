import cors from '@fastify/cors';
import Fastify, { FastifyError, FastifyInstance } from 'fastify';
import multipart from '@fastify/multipart';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';

import { ErrorHandler } from '../http/ErrorHandler';
import { IConvictProps } from '../../../config/IConvictProps';
import { ILogger } from '../../application/services/contracts/ILogger';

type Dependencies = {
  readonly config: IConvictProps;
  readonly logger: ILogger;
  readonly errorHandler: ErrorHandler;
};

/** Encapsula Fastify: plugins, error handler central y ciclo de vida. */
export class FastifyServer {
  readonly #dependencies: Dependencies;

  readonly #instance: FastifyInstance;

  private constructor(dependencies: Dependencies) {
    this.#dependencies = dependencies;
    this.#instance = Fastify({ logger: false, bodyLimit: dependencies.config.upload.maxBytes });
  }

  public static create(dependencies: Dependencies): FastifyServer {
    return new FastifyServer(dependencies);
  }

  public getInstance(): FastifyInstance {
    return this.#instance;
  }

  /**
   * Registra plugins ANTES de las rutas: el hook onRoute de swagger tiene que
   * estar activo cuando se agregan, si no la spec sale vacia.
   */
  public async prepare(): Promise<void> {
    const { config } = this.#dependencies;

    await this.#instance.register(cors, {
      origin: config.server.cors.origin.split(',').map((origin) => origin.trim()),
    });

    await this.#instance.register(multipart, {
      limits: { fileSize: config.upload.maxBytes, files: 1 },
    });

    if (config.server.swagger.enabled) {
      await this.#instance.register(swagger, {
        openapi: {
          info: {
            title: 'Document Processing API',
            description: 'Procesamiento asincrono de archivos CSV de datos de actividad.',
            version: '1.0.0',
          },
          servers: [{ url: `http://localhost:${config.server.port}` }],
        },
      });

      await this.#instance.register(swaggerUi, { routePrefix: config.server.swagger.routePrefix });
    }

    this.#instance.setErrorHandler((error, request, reply) => {
      this.#dependencies.errorHandler.handle(error as FastifyError, request, reply);
    });

    // Una ruta inexistente tambien responde con el envelope { error: { code, message } },
    // para que el cliente no tenga que manejar dos formas distintas de error.
    this.#instance.setNotFoundHandler((request, reply) => {
      void reply.status(404).send({
        error: {
          code: 'ROUTE_NOT_FOUND',
          message: `La ruta ${request.method} ${request.url} no existe`,
        },
      });
    });

    this.#instance.get('/health', { schema: { hide: true } }, async () => ({
      status: 'ok',
      environment: config.env,
    }));
  }

  public async start(): Promise<void> {
    const { config } = this.#dependencies;

    await this.#instance.listen({ port: config.server.port, host: config.server.host });

    this.#dependencies.logger.info('API escuchando', {
      port: config.server.port,
      environment: config.env,
      docs: config.server.swagger.enabled ? config.server.swagger.routePrefix : 'deshabilitado',
      storageDriver: config.storage.driver,
      queueDriver: config.queue.driver,
    });
  }

  public async stop(): Promise<void> {
    await this.#instance.close();
  }
}
