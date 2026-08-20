import { DomainError, ErrorMetadata } from '../../../shared/domain/errors/DomainError';
import { ErrorCode } from '../../../shared/domain/errors/ErrorCode';

type Context = {
  readonly field: 'category' | 'amount' | 'unit' | 'date';
  readonly reason: string;
};

/**
 * Error de validacion de un campo de una fila del CSV.
 * El worker lo acumula por fila para poblar `validationErrors` del upload.
 */
export class InvalidActivityFieldError extends DomainError {
  readonly #context: Context;

  private constructor(context: Context) {
    super(context.reason);
    this.#context = context;
  }

  public static create(context: Context): InvalidActivityFieldError {
    return new InvalidActivityFieldError(context);
  }

  public getField(): Context['field'] {
    return this.#context.field;
  }

  public override getMetadata(): ErrorMetadata {
    return {
      code: ErrorCode.VALIDATION_ERROR,
      message: this.message,
      statusCode: 400,
      context: { ...this.#context },
    };
  }
}
