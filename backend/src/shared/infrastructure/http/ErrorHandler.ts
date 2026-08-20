import { FastifyError, FastifyReply, FastifyRequest } from 'fastify';

import { DomainError } from '../../domain/errors/DomainError';
import { ErrorCode } from '../../domain/errors/ErrorCode';
import { ILogger } from '../../application/services/contracts/ILogger';

type Dependencies = {
  readonly logger: ILogger;
  readonly exposeInternalDetails: boolean;
};

/**
 * Manejador central de errores (Art. 3). Es el unico lugar del sistema que
 * convierte una excepcion en respuesta HTTP: los controllers no atrapan nada.
 */
export class ErrorHandler {
  readonly #dependencies: Dependencies;

  private constructor(dependencies: Dependencies) {
    this.#dependencies = dependencies;
  }

  public static create(dependencies: Dependencies): ErrorHandler {
    return new ErrorHandler(dependencies);
  }

  public handle(error: FastifyError, request: FastifyRequest, reply: FastifyReply): void {
    if (error instanceof DomainError) {
      const metadata = error.getMetadata();

      this.#dependencies.logger.warn('Error de dominio no manejado por el controller', {
        code: metadata.code,
        path: request.url,
      });

      void reply.status(metadata.statusCode).send({
        error: { code: metadata.code, message: metadata.message },
      });
      return;
    }

    // Errores de validacion de esquema de Fastify.
    if (error.validation !== undefined) {
      void reply.status(400).send({
        error: { code: ErrorCode.VALIDATION_ERROR, message: error.message },
      });
      return;
    }

    // Peticion mal formada: no es multipart o no trae el campo de archivo.
    if (error.code === 'FST_INVALID_MULTIPART_CONTENT_TYPE' || error.code === 'FST_FILES_LIMIT') {
      void reply.status(400).send({
        error: {
          code: ErrorCode.MISSING_FILE,
          message: 'La peticion debe enviarse como multipart/form-data con un campo "file"',
        },
      });
      return;
    }

    // Limite de tamano de @fastify/multipart.
    if (error.code === 'FST_REQ_FILE_TOO_LARGE') {
      void reply.status(400).send({
        error: { code: ErrorCode.FILE_TOO_LARGE, message: 'El archivo supera el tamano maximo permitido' },
      });
      return;
    }

    this.#dependencies.logger.error('Error no controlado', {
      path: request.url,
      method: request.method,
      error: error.message,
      stack: error.stack,
    });

    void reply.status(500).send({
      error: {
        code: ErrorCode.INTERNAL_ERROR,
        message: this.#dependencies.exposeInternalDetails ? error.message : 'Error interno del servidor',
      },
    });
  }
}
