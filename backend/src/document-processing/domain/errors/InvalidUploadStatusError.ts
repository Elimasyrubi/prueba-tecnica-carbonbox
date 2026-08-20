import { DomainError, ErrorMetadata } from '../../../shared/domain/errors/DomainError';
import { ErrorCode } from '../../../shared/domain/errors/ErrorCode';

type Context = {
  readonly value: string;
};

export class InvalidUploadStatusError extends DomainError {
  readonly #context: Context;

  private constructor(context: Context) {
    super(`"${context.value}" no es un estado de upload valido`);
    this.#context = context;
  }

  public static create(context: Context): InvalidUploadStatusError {
    return new InvalidUploadStatusError(context);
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
