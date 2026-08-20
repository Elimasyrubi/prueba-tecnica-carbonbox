import { IEither, Left, Right } from '../../../shared/domain/Either';
import { ValueObject } from '../../../shared/domain/ValueObject';
import { InvalidFileNameError } from '../errors/InvalidFileNameError';

type Props = {
  readonly value: string;
};

const MAX_LENGTH = 255;
const CSV_EXTENSION = '.csv';
const PATH_SEPARATORS = ['/', '\\', '..'];
// Whitelist: cierra traversal codificado (%2e%2e%2f), NUL, saltos de linea y
// caracteres de control de direccion que permiten spoofing visual del nombre.
const ALLOWED_CHARACTERS = /^[A-Za-z0-9._ ()-]+$/;

/**
 * Nombre de archivo aceptado por el sistema: no vacio, extension .csv y
 * sin separadores de ruta (evita path traversal al construir la clave de S3).
 */
export class FileName extends ValueObject<Props> {
  private constructor(props: Props) {
    super(props);
  }

  /** Rehidrata desde persistencia. No revalida: el dato ya paso por create(). */
  public static fromPrimitive(value: string): FileName {
    return new FileName({ value });
  }

  public static create(value: string): IEither<InvalidFileNameError, FileName> {
    const trimmed = typeof value === 'string' ? value.trim() : '';

    if (trimmed.length === 0) {
      return Left.create(
        InvalidFileNameError.create({ value: String(value), reason: 'El nombre de archivo es obligatorio' }),
      );
    }

    if (trimmed.length > MAX_LENGTH) {
      return Left.create(
        InvalidFileNameError.create({
          value: trimmed,
          reason: `El nombre de archivo supera ${MAX_LENGTH} caracteres`,
        }),
      );
    }

    const hasPathSeparator = PATH_SEPARATORS.some((separator) => trimmed.includes(separator));

    if (hasPathSeparator) {
      return Left.create(
        InvalidFileNameError.create({
          value: trimmed,
          reason: 'El nombre de archivo no puede contener separadores de ruta',
        }),
      );
    }

    if (!ALLOWED_CHARACTERS.test(trimmed)) {
      return Left.create(
        InvalidFileNameError.create({
          value: trimmed,
          reason: 'El nombre de archivo contiene caracteres no permitidos',
        }),
      );
    }

    if (trimmed.length <= CSV_EXTENSION.length) {
      return Left.create(
        InvalidFileNameError.create({ value: trimmed, reason: 'El nombre de archivo no puede ser solo la extension' }),
      );
    }

    if (!trimmed.toLowerCase().endsWith(CSV_EXTENSION)) {
      return Left.create(
        InvalidFileNameError.create({ value: trimmed, reason: 'Solo se aceptan archivos .csv' }),
      );
    }

    return Right.create(new FileName({ value: trimmed }));
  }

  public getValue(): string {
    return this.props.value;
  }
}
