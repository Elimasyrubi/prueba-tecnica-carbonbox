import { DomainError, ErrorMetadata } from '../../../shared/domain/errors/DomainError';
import { ErrorCode } from '../../../shared/domain/errors/ErrorCode';

type Context = {
  readonly uploadId: string;
  readonly reason: string;
  readonly cause?: unknown;
};

/** Fallo irrecuperable durante el procesamiento asincrono del archivo. */
export class FileProcessingError extends DomainError {
  readonly #context: Context;

  private constructor(context: Context) {
    super(context.reason);
    this.#context = context;
  }

  public static create(context: Context): FileProcessingError {
    return new FileProcessingError(context);
  }

  public override getMetadata(): ErrorMetadata {
    return {
      code: ErrorCode.FILE_PROCESSING_FAILED,
      message: this.message,
      statusCode: 500,
      context: {
        uploadId: this.#context.uploadId,
        cause: this.#context.cause instanceof Error ? this.#context.cause.message : undefined,
      },
    };
  }
}
