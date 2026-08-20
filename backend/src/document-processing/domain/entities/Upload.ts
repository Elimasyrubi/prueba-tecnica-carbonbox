import { AggregateRoot } from '../../../shared/domain/AggregateRoot';
import { IEither, Left, Right } from '../../../shared/domain/Either';
import { FileName } from '../value-objects/FileName';
import { InvalidCompletionSummaryError } from '../errors/InvalidCompletionSummaryError';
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
      validationErrors:
        primitives.validationErrors === null ? null : primitives.validationErrors.map((detail) => ({ ...detail })),
      createdAt: new Date(primitives.createdAt.getTime()),
      updatedAt: new Date(primitives.updatedAt.getTime()),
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

  /**
   * Avance parcial mientras se procesa: alimenta la barra de progreso de la UI
   * sin cerrar el upload. Solo tiene sentido en PROCESSING.
   */
  public recordProgress(progress: {
    readonly processedRows: number;
    readonly failedRows: number;
    readonly validationErrors?: readonly ValidationErrorDetail[];
  }): IEither<InvalidStatusTransitionError, void> {
    if (!this.#props.status.isProcessing()) {
      return Left.create(
        InvalidStatusTransitionError.create({
          from: this.#props.status.getValue(),
          to: UploadStatusEnum.PROCESSING,
        }),
      );
    }

    this.#props.processedRows = progress.processedRows;
    this.#props.failedRows = progress.failedRows;

    if (progress.validationErrors !== undefined && progress.validationErrors.length > 0) {
      this.#props.validationErrors = progress.validationErrors.map((detail) => ({ ...detail }));
    }

    this.#touch();

    return Right.create(undefined);
  }

  /**
   * PROCESSING -> COMPLETED con el resumen del procesamiento.
   * Invariante del spec: un upload sin ninguna fila valida NO se completa,
   * corresponde markFailed. La regla vive aqui, no en el handler (Art. 4).
   */
  public markCompleted(
    summary: CompletionSummary,
  ): IEither<InvalidStatusTransitionError | InvalidCompletionSummaryError, void> {
    if (summary.processedRows <= 0) {
      return Left.create(
        InvalidCompletionSummaryError.create({
          reason: 'Un upload sin filas validas no puede completarse, debe marcarse como fallido',
          totalRows: summary.totalRows,
          processedRows: summary.processedRows,
          failedRows: summary.failedRows,
        }),
      );
    }

    if (summary.processedRows + summary.failedRows > summary.totalRows) {
      return Left.create(
        InvalidCompletionSummaryError.create({
          reason: 'Las filas procesadas y fallidas no pueden superar el total de filas',
          totalRows: summary.totalRows,
          processedRows: summary.processedRows,
          failedRows: summary.failedRows,
        }),
      );
    }

    const nextStatusOrError = this.#props.status.transitionTo(UploadStatusEnum.COMPLETED);

    if (nextStatusOrError.isLeft()) {
      return Left.create(nextStatusOrError.value);
    }

    this.#props.status = nextStatusOrError.value;
    this.#props.totalRows = summary.totalRows;
    this.#props.processedRows = summary.processedRows;
    this.#props.failedRows = summary.failedRows;
    this.#props.validationErrors =
      summary.validationErrors.length > 0 ? summary.validationErrors.map((detail) => ({ ...detail })) : null;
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
        this.#props.validationErrors = summary.validationErrors.map((detail) => ({ ...detail }));
      }
    }

    this.#touch();

    return Right.create(undefined);
  }

  /** Devuelve copias: Date y array son mutables y filtrarian el estado interno. */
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
      validationErrors:
        this.#props.validationErrors === null
          ? null
          : this.#props.validationErrors.map((detail) => ({ ...detail })),
      createdAt: new Date(this.#props.createdAt.getTime()),
      updatedAt: new Date(this.#props.updatedAt.getTime()),
    };
  }

  #touch(): void {
    this.#props.updatedAt = new Date();
  }
}
