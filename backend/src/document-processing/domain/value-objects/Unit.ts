import { IEither, Left, Right } from '../../../shared/domain/Either';
import { ValueObject } from '../../../shared/domain/ValueObject';
import { InvalidActivityFieldError } from '../errors/InvalidActivityFieldError';

type Props = {
  readonly value: string;
};

const MAX_LENGTH = 30;

/** Unidad de medida de la actividad (kWh, m3, km, kg). No puede estar vacia. */
export class Unit extends ValueObject<Props> {
  private constructor(props: Props) {
    super(props);
  }

  /** Rehidrata desde persistencia. No revalida: el dato ya paso por create(). */
  public static fromPrimitive(value: string): Unit {
    return new Unit({ value });
  }

  public static create(value: string): IEither<InvalidActivityFieldError, Unit> {
    const trimmed = typeof value === 'string' ? value.trim() : '';

    if (trimmed.length === 0) {
      return Left.create(InvalidActivityFieldError.create({ field: 'unit', reason: 'La unidad es obligatoria' }));
    }

    if (trimmed.length > MAX_LENGTH) {
      return Left.create(
        InvalidActivityFieldError.create({ field: 'unit', reason: `La unidad supera ${MAX_LENGTH} caracteres` }),
      );
    }

    return Right.create(new Unit({ value: trimmed }));
  }

  public getValue(): string {
    return this.props.value;
  }
}
