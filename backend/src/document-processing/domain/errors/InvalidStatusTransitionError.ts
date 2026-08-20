import { DomainError, ErrorMetadata } from '../../../shared/domain/errors/DomainError';
import { ErrorCode } from '../../../shared/domain/errors/ErrorCode';

type Context = {
  readonly from: string;
  readonly to: string;
};

/**
 * Se devuelve cuando se intenta una transicion que la maquina de estados
 * del agregado Upload no permite (por ejemplo COMPLETED -> PROCESSING).
 */
export class InvalidStatusTransitionError extends DomainError {
  readonly #context: Context;

  private constructor(context: Context) {
    super(`Transicion de estado invalida: ${context.from} -> ${context.to}`);
    this.#context = context;
  }

  public static create(context: Context): InvalidStatusTransitionError {
    return new InvalidStatusTransitionError(context);
  }

  public override getMetadata(): ErrorMetadata {
    return {
      code: ErrorCode.INVALID_STATUS_TRANSITION,
      message: this.message,
      statusCode: 409,
      context: { ...this.#context },
    };
  }
}
