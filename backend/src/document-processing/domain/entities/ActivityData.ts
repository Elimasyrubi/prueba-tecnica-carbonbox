import { IEither, Left, Right } from '../../../shared/domain/Either';
import { ActivityDate } from '../value-objects/ActivityDate';
import { Amount } from '../value-objects/Amount';
import { Category } from '../value-objects/Category';
import { InvalidActivityFieldError } from '../errors/InvalidActivityFieldError';
import { Unit } from '../value-objects/Unit';

export type ActivityDataPrimitives = {
  readonly id: string;
  readonly uploadId: string;
  readonly rowNumber: number;
  readonly category: string;
  readonly amount: number;
  readonly unit: string;
  readonly date: Date;
};

type Props = {
  readonly id: string;
  readonly uploadId: string;
  readonly rowNumber: number;
  readonly category: Category;
  readonly amount: Amount;
  readonly unit: Unit;
  readonly date: ActivityDate;
};

export type CreateActivityDataInput = {
  readonly id: string;
  readonly uploadId: string;
  readonly rowNumber: number;
  readonly category: string;
  readonly amount: string | number;
  readonly unit: string;
  readonly date: string | Date;
};

/**
 * Fila valida de datos de actividad. Pertenece al agregado Upload:
 * no se crea ni se consulta fuera del contexto de su upload.
 */
export class ActivityData {
  readonly #props: Props;

  private constructor(props: Props) {
    this.#props = props;
  }

  /**
   * Construye la entidad validando todos sus campos. Devuelve el primer
   * error encontrado; el llamador (el parser) acumula los de cada fila.
   */
  public static create(input: CreateActivityDataInput): IEither<InvalidActivityFieldError, ActivityData> {
    const categoryOrError = Category.create(input.category);
    if (categoryOrError.isLeft()) {
      return Left.create(categoryOrError.value);
    }

    const amountOrError = Amount.create(input.amount);
    if (amountOrError.isLeft()) {
      return Left.create(amountOrError.value);
    }

    const unitOrError = Unit.create(input.unit);
    if (unitOrError.isLeft()) {
      return Left.create(unitOrError.value);
    }

    const dateOrError = ActivityDate.create(input.date);
    if (dateOrError.isLeft()) {
      return Left.create(dateOrError.value);
    }

    return Right.create(
      new ActivityData({
        id: input.id,
        uploadId: input.uploadId,
        rowNumber: input.rowNumber,
        category: categoryOrError.value,
        amount: amountOrError.value,
        unit: unitOrError.value,
        date: dateOrError.value,
      }),
    );
  }

  /**
   * Rehidrata la entidad desde persistencia. No revalida: los datos ya
   * pasaron por `create()` antes de guardarse.
   */
  public static fromPrimitives(primitives: ActivityDataPrimitives): ActivityData {
    return new ActivityData({
      id: primitives.id,
      uploadId: primitives.uploadId,
      rowNumber: primitives.rowNumber,
      category: Category.fromPrimitive(primitives.category),
      amount: Amount.fromPrimitive(primitives.amount),
      unit: Unit.fromPrimitive(primitives.unit),
      date: ActivityDate.fromPrimitive(primitives.date),
    });
  }

  public getId(): string {
    return this.#props.id;
  }

  public getUploadId(): string {
    return this.#props.uploadId;
  }

  public getRowNumber(): number {
    return this.#props.rowNumber;
  }

  public toPrimitives(): ActivityDataPrimitives {
    return {
      id: this.#props.id,
      uploadId: this.#props.uploadId,
      rowNumber: this.#props.rowNumber,
      category: this.#props.category.getValue(),
      amount: this.#props.amount.getValue(),
      unit: this.#props.unit.getValue(),
      date: this.#props.date.getValue(),
    };
  }
}
