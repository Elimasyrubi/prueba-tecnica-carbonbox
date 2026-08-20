import { DomainError } from '../../domain/errors/DomainError';
import { HttpErrorBody, HttpPaginatedBody, IHttpResponse } from '../../infrastructure/http/contracts/IHttpResponse';

/**
 * Helpers de respuesta compartidos. Los controllers no llevan try/catch:
 * traducen el Left a respuesta y dejan que lo inesperado suba al error
 * handler central de Fastify (Art. 3).
 */
export abstract class BaseController {
  protected ok<T>(data: T): IHttpResponse<T> {
    return { statusCode: 200, body: { data } };
  }

  protected created<T>(data: T): IHttpResponse<T> {
    return { statusCode: 201, body: { data } };
  }

  /** Devuelve el paginado plano, sin envolverlo otra vez en { data }. */
  protected okPaginated<T>(result: HttpPaginatedBody<T>): IHttpResponse<T> {
    return { statusCode: 200, body: result };
  }

  protected fromDomainError(error: DomainError): IHttpResponse<never> {
    const metadata = error.getMetadata();

    const body: HttpErrorBody = {
      error: {
        code: metadata.code,
        message: metadata.message,
        ...(metadata.context === undefined ? {} : { context: metadata.context }),
      },
    };

    return { statusCode: metadata.statusCode, body };
  }
}
