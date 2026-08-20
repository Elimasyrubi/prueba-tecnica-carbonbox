import { DomainError, ErrorMetadata } from '../../domain/errors/DomainError';
import { ErrorCode } from '../../domain/errors/ErrorCode';

type Context = {
  readonly handlerName: string;
  readonly bus: 'command' | 'query';
};

/** Error de programacion: se pidio ejecutar algo que nadie registro. */
export class HandlerNotRegisteredError extends DomainError {
  readonly #context: Context;

  private constructor(context: Context) {
    super(`No hay handler registrado para "${context.handlerName}" en el ${context.bus} bus`);
    this.#context = context;
  }

  public static create(context: Context): HandlerNotRegisteredError {
    return new HandlerNotRegisteredError(context);
  }

  public override getMetadata(): ErrorMetadata {
    return {
      code: ErrorCode.INTERNAL_ERROR,
      message: this.message,
      statusCode: 500,
      context: { ...this.#context },
    };
  }
}
