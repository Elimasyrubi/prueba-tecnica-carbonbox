import { v4 as uuid } from 'uuid';

import { ActivityData } from '../../../domain/entities/ActivityData';
import { DomainError } from '../../../../shared/domain/errors/DomainError';
import { FileProcessingError } from '../../exceptions/FileProcessingError';
import { IActivityDataRepository } from '../../../domain/repositories/IActivityDataRepository';
import { ICommandHandler } from '../../../../shared/application/contracts/ICommandHandler';
import { ICsvParserService } from '../../services/contracts/ICsvParserService';
import { IEither, Left, Right } from '../../../../shared/domain/Either';
import { IFileStorage } from '../../../../shared/infrastructure/storage/contracts/IFileStorage';
import { ILogger } from '../../../../shared/application/services/contracts/ILogger';
import { IUploadRepository } from '../../../domain/repositories/IUploadRepository';
import { ProcessFileCommand } from '../objects/ProcessFileCommand';
import { ProcessFileResult } from '../types/ProcessFileTypes';
import { Upload, ValidationErrorDetail } from '../../../domain/entities/Upload';
import { UploadNotFoundError } from '../../exceptions/UploadNotFoundError';

type Dependencies = {
  readonly uploadRepository: IUploadRepository;
  readonly activityDataRepository: IActivityDataRepository;
  readonly fileStorage: IFileStorage;
  readonly csvParserService: ICsvParserService;
  readonly logger: ILogger;
  readonly maxValidationErrorsStored: number;
};

/**
 * Corazon del procesamiento asincrono. Es idempotente: SQS entrega al menos
 * una vez, asi que reprocesar un mensaje no puede duplicar filas ni romper
 * el estado del agregado.
 */
export class ProcessFileCommandHandler implements ICommandHandler<ProcessFileCommand, ProcessFileResult> {
  readonly #dependencies: Dependencies;

  private constructor(dependencies: Dependencies) {
    this.#dependencies = dependencies;
  }

  public static create(dependencies: Dependencies): ProcessFileCommandHandler {
    return new ProcessFileCommandHandler(dependencies);
  }

  public async execute(command: ProcessFileCommand): Promise<IEither<DomainError, ProcessFileResult>> {
    const { uploadId, fileKey } = command.getInput();

    const upload = await this.#dependencies.uploadRepository.findById(uploadId);

    if (upload === null) {
      // El mensaje no va a mejorar con reintentos: se ackea y se registra.
      this.#dependencies.logger.warn('Mensaje para un upload inexistente, se descarta', { uploadId });
      return Left.create(UploadNotFoundError.create({ uploadId }));
    }

    if (upload.isTerminal()) {
      this.#dependencies.logger.info('El upload ya estaba en estado terminal, no se reprocesa', {
        uploadId,
        status: upload.getStatus().getValue(),
      });

      return Right.create(this.#buildSkippedResult(upload));
    }

    const markProcessingResult = upload.markProcessing();

    if (markProcessingResult.isLeft()) {
      return Left.create(markProcessingResult.value);
    }

    await this.#dependencies.uploadRepository.save(upload);

    return this.#processFile(upload, uploadId, fileKey);
  }

  async #processFile(
    upload: Upload,
    uploadId: string,
    fileKey: string,
  ): Promise<IEither<DomainError, ProcessFileResult>> {
    let insertedRows = 0;
    let failedRows = 0;
    const validationErrors: ValidationErrorDetail[] = [];

    try {
      const stream = await this.#dependencies.fileStorage.getStream(fileKey);

      const outcome = await this.#dependencies.csvParserService.parse(stream, async (chunk) => {
        const entities: ActivityData[] = [];

        for (const row of chunk.validRows) {
          const entityOrError = ActivityData.create({
            id: uuid(),
            uploadId,
            rowNumber: row.rowNumber,
            category: row.category,
            amount: row.amount,
            unit: row.unit,
            date: row.date,
          });

          if (entityOrError.isRight()) {
            entities.push(entityOrError.value);
          }
        }

        // skipDuplicates: si el mensaje se reprocesa, las filas ya escritas se ignoran.
        insertedRows += await this.#dependencies.activityDataRepository.saveMany(entities);
        failedRows += chunk.errors.length;

        for (const error of chunk.errors) {
          if (validationErrors.length < this.#dependencies.maxValidationErrorsStored) {
            validationErrors.push(error);
          }
        }

        // Avance parcial para que la UI muestre progreso real durante PROCESSING.
        upload.recordProgress({ processedRows: insertedRows, failedRows, validationErrors });
        await this.#dependencies.uploadRepository.save(upload);
      });

      return this.#finish(upload, uploadId, outcome.totalRows, insertedRows, failedRows, validationErrors);
    } catch (error) {
      // Unico try/catch: traduce el fallo del borde de infraestructura
      // (storage o parser) en un estado de dominio coherente.
      const reason = error instanceof Error ? error.message : 'Error desconocido al procesar el archivo';

      this.#dependencies.logger.error('Fallo el procesamiento del archivo', { uploadId, error: reason });

      const markFailedResult = upload.markFailed(reason, {
        processedRows: insertedRows,
        failedRows,
        validationErrors,
      });

      if (markFailedResult.isRight()) {
        await this.#dependencies.uploadRepository.save(upload);
      }

      return Left.create(FileProcessingError.create({ uploadId, reason, cause: error }));
    }
  }

  async #finish(
    upload: Upload,
    uploadId: string,
    totalRows: number,
    insertedRows: number,
    failedRows: number,
    validationErrors: readonly ValidationErrorDetail[],
  ): Promise<IEither<DomainError, ProcessFileResult>> {
    // Al reprocesar, saveMany devuelve 0 para filas ya escritas: se consulta
    // el total real persistido para no reportar de menos.
    const persistedRows = await this.#dependencies.activityDataRepository.countByUploadId(uploadId);
    const processedRows = Math.max(insertedRows, persistedRows);

    if (processedRows === 0) {
      const reason =
        totalRows === 0
          ? 'El archivo no contiene filas de datos'
          : 'Ninguna fila del archivo supero las validaciones';

      const markFailedResult = upload.markFailed(reason, { totalRows, processedRows: 0, failedRows, validationErrors });

      if (markFailedResult.isLeft()) {
        return Left.create(markFailedResult.value);
      }

      await this.#dependencies.uploadRepository.save(upload);

      this.#dependencies.logger.warn('Upload marcado como fallido', { uploadId, reason, totalRows, failedRows });

      return Right.create(this.#buildResult(upload, totalRows, 0, failedRows));
    }

    const markCompletedResult = upload.markCompleted({
      totalRows,
      processedRows,
      failedRows,
      validationErrors,
    });

    if (markCompletedResult.isLeft()) {
      return Left.create(markCompletedResult.value);
    }

    await this.#dependencies.uploadRepository.save(upload);

    this.#dependencies.logger.info('Upload procesado', { uploadId, totalRows, processedRows, failedRows });

    return Right.create(this.#buildResult(upload, totalRows, processedRows, failedRows));
  }

  #buildResult(upload: Upload, totalRows: number, processedRows: number, failedRows: number): ProcessFileResult {
    return {
      uploadId: upload.getId(),
      status: upload.getStatus().getValue(),
      totalRows,
      processedRows,
      failedRows,
      skipped: false,
    };
  }

  #buildSkippedResult(upload: Upload): ProcessFileResult {
    const primitives = upload.toPrimitives();

    return {
      uploadId: primitives.id,
      status: primitives.status,
      totalRows: primitives.totalRows ?? 0,
      processedRows: primitives.processedRows ?? 0,
      failedRows: primitives.failedRows ?? 0,
      skipped: true,
    };
  }
}
