import { DomainError, ErrorMetadata } from '../../../domain/errors/DomainError';
import { ErrorCode } from '../../../domain/errors/ErrorCode';

type Context = {
  readonly operation: 'publish' | 'receive' | 'delete';
  readonly cause?: unknown;
};

export class MessagingError extends DomainError {
  readonly #context: Context;

  private constructor(context: Context) {
    super(`Fallo la operacion "${context.operation}" contra la cola de mensajes`);
    this.#context = context;
  }

  public static create(context: Context): MessagingError {
    return new MessagingError(context);
  }

  public override getMetadata(): ErrorMetadata {
    return {
      code: ErrorCode.MESSAGING_ERROR,
      message: this.message,
      statusCode: 500,
      context: {
        operation: this.#context.operation,
        cause: this.#context.cause instanceof Error ? this.#context.cause.message : undefined,
      },
    };
  }
}
