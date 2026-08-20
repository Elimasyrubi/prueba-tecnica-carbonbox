import { IEither, Left, Right } from '../../../shared/domain/Either';
import { ValueObject } from '../../../shared/domain/ValueObject';
import { InvalidStatusTransitionError } from '../errors/InvalidStatusTransitionError';
import { InvalidUploadStatusError } from '../errors/InvalidUploadStatusError';

export enum UploadStatusEnum {
  PENDING = 'PENDING',
  PROCESSING = 'PROCESSING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
}

type Props = {
  readonly value: UploadStatusEnum;
};

const TRANSITIONS: Readonly<Record<UploadStatusEnum, readonly UploadStatusEnum[]>> = {
  [UploadStatusEnum.PENDING]: [UploadStatusEnum.PROCESSING, UploadStatusEnum.FAILED],
  [UploadStatusEnum.PROCESSING]: [UploadStatusEnum.COMPLETED, UploadStatusEnum.FAILED],
  [UploadStatusEnum.COMPLETED]: [],
  [UploadStatusEnum.FAILED]: [],
};

/**
 * Encapsula la maquina de estados del procesamiento.
 * PENDING -> PROCESSING -> COMPLETED | FAILED, y PENDING -> FAILED
 * (fallo antes de empezar a parsear). Los terminales son inmutables.
 */
export class UploadStatus extends ValueObject<Props> {
  private constructor(props: Props) {
    super(props);
  }

  /**
   * Rehidrata desde persistencia. La columna es un String en la base, asi que
   * un valor corrupto es representable: se degrada a FAILED en vez de construir
   * un VO que reviente al consultar la tabla de transiciones.
   */
  public static fromPrimitive(value: string): UploadStatus {
    const isKnownStatus = Object.values(UploadStatusEnum).includes(value as UploadStatusEnum);

    return new UploadStatus({ value: isKnownStatus ? (value as UploadStatusEnum) : UploadStatusEnum.FAILED });
  }

  public static create(value: string): IEither<InvalidUploadStatusError, UploadStatus> {
    const isKnownStatus = Object.values(UploadStatusEnum).includes(value as UploadStatusEnum);

    if (!isKnownStatus) {
      return Left.create(InvalidUploadStatusError.create({ value }));
    }

    return Right.create(new UploadStatus({ value: value as UploadStatusEnum }));
  }

  public static pending(): UploadStatus {
    return new UploadStatus({ value: UploadStatusEnum.PENDING });
  }

  public getValue(): UploadStatusEnum {
    return this.props.value;
  }

  public isTerminal(): boolean {
    return this.#allowedTransitions().length === 0;
  }

  public isPending(): boolean {
    return this.props.value === UploadStatusEnum.PENDING;
  }

  public isProcessing(): boolean {
    return this.props.value === UploadStatusEnum.PROCESSING;
  }

  public isCompleted(): boolean {
    return this.props.value === UploadStatusEnum.COMPLETED;
  }

  public canTransitionTo(next: UploadStatusEnum): boolean {
    return this.#allowedTransitions().includes(next);
  }

  #allowedTransitions(): readonly UploadStatusEnum[] {
    return TRANSITIONS[this.props.value] ?? [];
  }

  public transitionTo(next: UploadStatusEnum): IEither<InvalidStatusTransitionError, UploadStatus> {
    if (!this.canTransitionTo(next)) {
      return Left.create(InvalidStatusTransitionError.create({ from: this.props.value, to: next }));
    }

    return Right.create(new UploadStatus({ value: next }));
  }
}
