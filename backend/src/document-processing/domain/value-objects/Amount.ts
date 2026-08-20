import { IEither, Left, Right } from '../../../shared/domain/Either';
import { ValueObject } from '../../../shared/domain/ValueObject';
import { InvalidActivityFieldError } from '../errors/InvalidActivityFieldError';

type Props = {
  readonly value: number;
};

// Decimal con signo opcional y notacion cientifica. Excluye hexadecimal,
// binario y octal, que Number() aceptaria y no tienen sentido en un CSV.
const DECIMAL_NUMBER = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;

/** Cantidad de actividad: numero finito estrictamente positivo. */
export class Amount extends ValueObject<Props> {
  private constructor(props: Props) {
    super(props);
  }

  /** Rehidrata desde persistencia. No revalida: el dato ya paso por create(). */
  public static fromPrimitive(value: number): Amount {
    return new Amount({ value });
  }

  public static create(value: string | number): IEither<InvalidActivityFieldError, Amount> {
    const raw = typeof value === 'string' ? value.trim() : value;

    if (raw === '' || raw === null || raw === undefined) {
      return Left.create(
        InvalidActivityFieldError.create({ field: 'amount', reason: 'La cantidad es obligatoria' }),
      );
    }

    if (typeof raw === 'string' && !DECIMAL_NUMBER.test(raw)) {
      return Left.create(
        InvalidActivityFieldError.create({
          field: 'amount',
          reason: `"${String(value)}" no es un numero valido`,
        }),
      );
    }

    if (typeof raw !== 'string' && typeof raw !== 'number') {
      return Left.create(
        InvalidActivityFieldError.create({ field: 'amount', reason: 'La cantidad no es un numero' }),
      );
    }

    const parsed = Number(raw);

    if (!Number.isFinite(parsed)) {
      return Left.create(
        InvalidActivityFieldError.create({
          field: 'amount',
          reason: `"${String(value)}" no es un numero valido`,
        }),
      );
    }

    if (parsed <= 0) {
      return Left.create(
        InvalidActivityFieldError.create({ field: 'amount', reason: 'La cantidad debe ser mayor a cero' }),
      );
    }

    return Right.create(new Amount({ value: parsed }));
  }

  public getValue(): number {
    return this.props.value;
  }
}
