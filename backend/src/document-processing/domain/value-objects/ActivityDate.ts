import { IEither, Left, Right } from '../../../shared/domain/Either';
import { ValueObject } from '../../../shared/domain/ValueObject';
import { InvalidActivityFieldError } from '../errors/InvalidActivityFieldError';

type Props = {
  readonly value: Date;
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Fecha de la actividad en formato estricto YYYY-MM-DD, normalizada a UTC
 * para que no dependa de la zona horaria del proceso que la parsea.
 */
export class ActivityDate extends ValueObject<Props> {
  private constructor(props: Props) {
    super(props);
  }

  /** Rehidrata desde persistencia. No revalida: el dato ya paso por create(). */
  public static fromPrimitive(value: Date): ActivityDate {
    return new ActivityDate({ value });
  }

  public static create(value: string | Date): IEither<InvalidActivityFieldError, ActivityDate> {
    if (value instanceof Date) {
      if (Number.isNaN(value.getTime())) {
        return Left.create(InvalidActivityFieldError.create({ field: 'date', reason: 'La fecha no es valida' }));
      }

      return Right.create(new ActivityDate({ value }));
    }

    const trimmed = typeof value === 'string' ? value.trim() : '';

    if (trimmed.length === 0) {
      return Left.create(InvalidActivityFieldError.create({ field: 'date', reason: 'La fecha es obligatoria' }));
    }

    if (!ISO_DATE.test(trimmed)) {
      return Left.create(
        InvalidActivityFieldError.create({
          field: 'date',
          reason: `"${trimmed}" no cumple el formato YYYY-MM-DD`,
        }),
      );
    }

    const parsed = new Date(`${trimmed}T00:00:00.000Z`);

    // Descarta fechas con formato correcto pero inexistentes (2024-02-31).
    if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== trimmed) {
      return Left.create(
        InvalidActivityFieldError.create({ field: 'date', reason: `"${trimmed}" no es una fecha existente` }),
      );
    }

    return Right.create(new ActivityDate({ value: parsed }));
  }

  /** Copia defensiva: Date es mutable y el VO debe ser inmutable de verdad. */
  public getValue(): Date {
    return new Date(this.props.value.getTime());
  }

  public toISODateString(): string {
    return this.props.value.toISOString().slice(0, 10);
  }
}
