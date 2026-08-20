import { DomainError, ErrorMetadata } from '../../../shared/domain/errors/DomainError';
import { ErrorCode } from '../../../shared/domain/errors/ErrorCode';

type Context = {
  readonly value: string;
  readonly reason: string;
};

export class InvalidFileNameError extends DomainError {
  readonly #context: Context;

  private constructor(context: Context) {
    super(context.reason);
    this.#context = context;
  }

  public static create(context: Context): InvalidFileNameError {
    return new InvalidFileNameError(context);
  }

  public override getMetadata(): ErrorMetadata {
    return {
      code: ErrorCode.INVALID_FILE_TYPE,
      message: this.message,
      statusCode: 400,
      context: { ...this.#context },
    };
  }
}
