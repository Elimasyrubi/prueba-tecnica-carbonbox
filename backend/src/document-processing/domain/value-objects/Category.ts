import { IEither, Left, Right } from '../../../shared/domain/Either';
import { ValueObject } from '../../../shared/domain/ValueObject';
import { InvalidActivityFieldError } from '../errors/InvalidActivityFieldError';

type Props = {
  readonly value: string;
};

const MAX_LENGTH = 120;

/** Categoria de la actividad (Electricity, Natural Gas, ...). No puede estar vacia. */
export class Category extends ValueObject<Props> {
  private constructor(props: Props) {
    super(props);
  }

  /** Rehidrata desde persistencia. No revalida: el dato ya paso por create(). */
  public static fromPrimitive(value: string): Category {
    return new Category({ value });
  }

  public static create(value: string): IEither<InvalidActivityFieldError, Category> {
    const trimmed = typeof value === 'string' ? value.trim() : '';

    if (trimmed.length === 0) {
      return Left.create(
        InvalidActivityFieldError.create({ field: 'category', reason: 'La categoria es obligatoria' }),
      );
    }

    if (trimmed.length > MAX_LENGTH) {
      return Left.create(
        InvalidActivityFieldError.create({
          field: 'category',
          reason: `La categoria supera ${MAX_LENGTH} caracteres`,
        }),
      );
    }

    return Right.create(new Category({ value: trimmed }));
  }

  public getValue(): string {
    return this.props.value;
  }
}
