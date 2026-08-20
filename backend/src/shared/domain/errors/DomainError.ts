import { ErrorCode } from './ErrorCode';

export type ErrorMetadata = {
  readonly code: ErrorCode;
  readonly message: string;
  readonly statusCode: number;
  readonly context?: Record<string, unknown>;
};

/**
 * Raiz de todos los errores de negocio. Cada error concreto expone su
 * metadata y el handler HTTP central la traduce a la respuesta.
 * Nunca se lanza: viaja dentro de un Left.
 */
export abstract class DomainError extends Error {
  protected constructor(message: string) {
    super(message);
    this.name = new.target.name;
    Object.setPrototypeOf(this, new.target.prototype);
  }

  public abstract getMetadata(): ErrorMetadata;
}
