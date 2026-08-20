import { IEither, Left, Right } from '../../../shared/domain/Either';
import { ValueObject } from '../../../shared/domain/ValueObject';
import { InvalidActivityFieldError } from '../errors/InvalidActivityFieldError';

type Props = {
  readonly value: number;
};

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
