import { DomainError, ErrorMetadata } from '../../../shared/domain/errors/DomainError';
import { ErrorCode } from '../../../shared/domain/errors/ErrorCode';

type Context = {
  readonly code:
    | ErrorCode.EMPTY_FILE
    | ErrorCode.FILE_TOO_LARGE
    | ErrorCode.MISSING_FILE
    | ErrorCode.INVALID_FILE_TYPE;
  readonly reason: string;
  readonly fileName?: string;
};

/** Problemas con el archivo recibido que no dependen de su nombre. */
export class InvalidFileError extends DomainError {
  readonly #context: Context;

  private constructor(context: Context) {
    super(context.reason);
    this.#context = context;
  }

  public static missing(): InvalidFileError {
    return new InvalidFileError({
      code: ErrorCode.MISSING_FILE,
      reason: 'La peticion no incluye ningun archivo',
    });
  }

  public static invalidMimeType(fileName: string, mimeType: string): InvalidFileError {
    return new InvalidFileError({
      code: ErrorCode.INVALID_FILE_TYPE,
      reason: `El tipo de contenido "${mimeType}" no corresponde a un CSV`,
      fileName,
    });
  }

  public static empty(fileName: string): InvalidFileError {
    return new InvalidFileError({
      code: ErrorCode.EMPTY_FILE,
      reason: 'El archivo esta vacio',
      fileName,
    });
  }

  public static tooLarge(fileName: string, maxBytes: number): InvalidFileError {
    return new InvalidFileError({
      code: ErrorCode.FILE_TOO_LARGE,
      reason: `El archivo supera el tamano maximo de ${Math.floor(maxBytes / 1024 / 1024)} MB`,
      fileName,
    });
  }

  public override getMetadata(): ErrorMetadata {
    return {
      code: this.#context.code,
      message: this.message,
      statusCode: 400,
      context: { fileName: this.#context.fileName },
    };
  }
}
