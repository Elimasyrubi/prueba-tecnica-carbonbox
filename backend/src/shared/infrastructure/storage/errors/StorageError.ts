import { DomainError, ErrorMetadata } from '../../../domain/errors/DomainError';
import { ErrorCode } from '../../../domain/errors/ErrorCode';

type Context = {
  readonly operation: 'save' | 'getStream' | 'exists';
  readonly key: string;
  readonly cause?: unknown;
};

/**
 * Error del borde de infraestructura de almacenamiento. Se lanza aqui
 * (no en dominio) y el llamador de aplicacion lo convierte en Left.
 */
export class StorageError extends DomainError {
  readonly #context: Context;

  private constructor(context: Context) {
    super(`Fallo la operacion "${context.operation}" sobre el archivo "${context.key}"`);
    this.#context = context;
  }

  public static create(context: Context): StorageError {
    return new StorageError(context);
  }

  public override getMetadata(): ErrorMetadata {
    return {
      code: ErrorCode.STORAGE_ERROR,
      message: this.message,
      statusCode: 500,
      context: {
        operation: this.#context.operation,
        key: this.#context.key,
        cause: this.#context.cause instanceof Error ? this.#context.cause.message : undefined,
      },
    };
  }
}
