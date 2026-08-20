import { AggregateRoot } from '../../../shared/domain/AggregateRoot';
import { IEither, Left, Right } from '../../../shared/domain/Either';
import { FileName } from '../value-objects/FileName';
import { InvalidStatusTransitionError } from '../errors/InvalidStatusTransitionError';
import { UploadStatus, UploadStatusEnum } from '../value-objects/UploadStatus';

export type ValidationErrorDetail = {
  readonly rowNumber: number;
  readonly field: string;
  readonly reason: string;
};

export type UploadPrimitives = {
  readonly id: string;
  readonly fileName: string;
  readonly fileUrl: string;
  readonly status: string;
  readonly userId: string;
  readonly totalRows: number | null;
  readonly processedRows: number | null;
  readonly failedRows: number | null;
  readonly errorMessage: string | null;
  readonly validationErrors: readonly ValidationErrorDetail[] | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
};

type Props = {
  readonly id: string;
  readonly fileName: FileName;
  readonly fileUrl: string;
  status: UploadStatus;
  readonly userId: string;
  totalRows: number | null;
  processedRows: number | null;
  failedRows: number | null;
  errorMessage: string | null;
  validationErrors: readonly ValidationErrorDetail[] | null;
  readonly createdAt: Date;
  updatedAt: Date;
};

export type CreateUploadProps = {
  readonly id: string;
  readonly fileName: FileName;
  readonly fileUrl: string;
  readonly userId: string;
  readonly createdAt?: Date;
};

export type CompletionSummary = {
  readonly totalRows: number;
  readonly processedRows: number;
  readonly failedRows: number;
  readonly validationErrors: readonly ValidationErrorDetail[];
};

/**
 * Aggregate root del bounded context. Concentra las invariantes del ciclo
 * de vida de una carga: solo el agregado decide si un cambio de estado es
 * legal, y toda transicion devuelve Either en vez de lanzar.
 */
export class Upload extends AggregateRoot<UploadPrimitives> {
  readonly #props: Props;

  private constructor(props: Props) {
    super(props.id);
    this.#props = props;
  }

  /** Crea una carga nueva. Siempre nace en PENDING. */
  public static create(props: CreateUploadProps): Upload {
    const now = props.createdAt ?? new Date();

    return new Upload({
      id: props.id,
      fileName: props.fileName,
      fileUrl: props.fileUrl,
      status: UploadStatus.pending(),
      userId: props.userId,
      totalRows: null,
      processedRows: null,
      failedRows: null,
      errorMessage: null,
      validationErrors: null,
      createdAt: now,
      updatedAt: now,
    });
  }

  /** Rehidrata desde persistencia sin revalidar reglas de creacion. */
  public static fromPrimitives(primitives: UploadPrimitives): Upload {
    return new Upload({
      id: primitives.id,
      fileName: FileName.fromPrimitive(primitives.fileName),
      fileUrl: primitives.fileUrl,
      status: UploadStatus.fromPrimitive(primitives.status),
      userId: primitives.userId,
      totalRows: primitives.totalRows,
      processedRows: primitives.processedRows,
      failedRows: primitives.failedRows,
      errorMessage: primitives.errorMessage,
      validationErrors: primitives.validationErrors,
      createdAt: primitives.createdAt,
      updatedAt: primitives.updatedAt,
    });
  }

  public getStatus(): UploadStatus {
    return this.#props.status;
  }

  public getFileName(): FileName {
    return this.#props.fileName;
  }

  public getFileUrl(): string {
    return this.#props.fileUrl;
  }

  public getUserId(): string {
    return this.#props.userId;
  }

  public isTerminal(): boolean {
    return this.#props.status.isTerminal();
  }

  /** PENDING -> PROCESSING. Registra el total de filas detectadas si se conoce. */
  public markProcessing(totalRows?: number): IEither<InvalidStatusTransitionError, void> {
    const nextStatusOrError = this.#props.status.transitionTo(UploadStatusEnum.PROCESSING);

    if (nextStatusOrError.isLeft()) {
      return Left.create(nextStatusOrError.value);
    }

    this.#props.status = nextStatusOrError.value;

    if (totalRows !== undefined) {
      this.#props.totalRows = totalRows;
    }

    this.#touch();

    return Right.create(undefined);
  }

  /** PROCESSING -> COMPLETED con el resumen del procesamiento. */
  public markCompleted(summary: CompletionSummary): IEither<InvalidStatusTransitionError, void> {
    const nextStatusOrError = this.#props.status.transitionTo(UploadStatusEnum.COMPLETED);

    if (nextStatusOrError.isLeft()) {
      return Left.create(nextStatusOrError.value);
    }

    this.#props.status = nextStatusOrError.value;
    this.#props.totalRows = summary.totalRows;
    this.#props.processedRows = summary.processedRows;
    this.#props.failedRows = summary.failedRows;
    this.#props.validationErrors = summary.validationErrors.length > 0 ? summary.validationErrors : null;
    this.#props.errorMessage = null;
    this.#touch();

    return Right.create(undefined);
  }

  /** PENDING | PROCESSING -> FAILED con el motivo del fallo. */
  public markFailed(
    errorMessage: string,
    summary?: Partial<CompletionSummary>,
  ): IEither<InvalidStatusTransitionError, void> {
    const nextStatusOrError = this.#props.status.transitionTo(UploadStatusEnum.FAILED);

    if (nextStatusOrError.isLeft()) {
      return Left.create(nextStatusOrError.value);
    }

    this.#props.status = nextStatusOrError.value;
    this.#props.errorMessage = errorMessage;

    if (summary !== undefined) {
      this.#props.totalRows = summary.totalRows ?? this.#props.totalRows;
      this.#props.processedRows = summary.processedRows ?? this.#props.processedRows;
      this.#props.failedRows = summary.failedRows ?? this.#props.failedRows;

      if (summary.validationErrors !== undefined && summary.validationErrors.length > 0) {
        this.#props.validationErrors = summary.validationErrors;
      }
    }

    this.#touch();

    return Right.create(undefined);
  }

  public override toPrimitives(): UploadPrimitives {
    return {
      id: this.#props.id,
      fileName: this.#props.fileName.getValue(),
      fileUrl: this.#props.fileUrl,
      status: this.#props.status.getValue(),
      userId: this.#props.userId,
      totalRows: this.#props.totalRows,
      processedRows: this.#props.processedRows,
      failedRows: this.#props.failedRows,
      errorMessage: this.#props.errorMessage,
      validationErrors: this.#props.validationErrors,
      createdAt: this.#props.createdAt,
      updatedAt: this.#props.updatedAt,
    };
  }

  #touch(): void {
    this.#props.updatedAt = new Date();
  }
}
