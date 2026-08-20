import { DomainError, ErrorMetadata } from '../../../shared/domain/errors/DomainError';
import { ErrorCode } from '../../../shared/domain/errors/ErrorCode';

type Context = {
  readonly uploadId: string;
};

export class UploadNotFoundError extends DomainError {
  readonly #context: Context;

  private constructor(context: Context) {
    super(`No existe un upload con id "${context.uploadId}"`);
    this.#context = context;
  }

  public static create(context: Context): UploadNotFoundError {
    return new UploadNotFoundError(context);
  }

  public override getMetadata(): ErrorMetadata {
    return {
      code: ErrorCode.UPLOAD_NOT_FOUND,
      message: this.message,
      statusCode: 404,
      context: { ...this.#context },
    };
  }
}
