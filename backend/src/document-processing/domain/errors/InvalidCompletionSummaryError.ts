import { DomainError, ErrorMetadata } from '../../../shared/domain/errors/DomainError';
import { ErrorCode } from '../../../shared/domain/errors/ErrorCode';

type Context = {
  readonly reason: string;
  readonly totalRows?: number;
  readonly processedRows?: number;
  readonly failedRows?: number;
};

/**
 * El agregado rechaza un resumen de procesamiento incoherente.
 * Regla del spec: un upload solo puede completarse con al menos una fila
 * valida; con cero filas validas corresponde FAILED.
 */
export class InvalidCompletionSummaryError extends DomainError {
  readonly #context: Context;

  private constructor(context: Context) {
    super(context.reason);
    this.#context = context;
  }

  public static create(context: Context): InvalidCompletionSummaryError {
    return new InvalidCompletionSummaryError(context);
  }

  public override getMetadata(): ErrorMetadata {
    return {
      code: ErrorCode.VALIDATION_ERROR,
      message: this.message,
      statusCode: 409,
      context: { ...this.#context },
    };
  }
}
