import { ActivityData } from '../../../domain/entities/ActivityData';
import { ActivityDataSummary, UploadSummary } from '../types/QueryTypes';
import { Upload } from '../../../domain/entities/Upload';

/**
 * Traduce agregados a los DTO de lectura. Vive en application porque es
 * parte del contrato de las queries, no de la persistencia.
 */
export class UploadQueryMapper {
  private constructor() {}

  public static create(): UploadQueryMapper {
    return new UploadQueryMapper();
  }

  public toUploadSummary(upload: Upload): UploadSummary {
    const primitives = upload.toPrimitives();

    return {
      id: primitives.id,
      fileName: primitives.fileName,
      status: primitives.status,
      userId: primitives.userId,
      totalRows: primitives.totalRows,
      processedRows: primitives.processedRows,
      failedRows: primitives.failedRows,
      errorMessage: primitives.errorMessage,
      validationErrors:
        primitives.validationErrors === null
          ? null
          : primitives.validationErrors.map((detail) => ({ ...detail })),
      createdAt: primitives.createdAt.toISOString(),
      updatedAt: primitives.updatedAt.toISOString(),
    };
  }

  public toActivityDataSummary(activityData: ActivityData): ActivityDataSummary {
    const primitives = activityData.toPrimitives();

    return {
      id: primitives.id,
      rowNumber: primitives.rowNumber,
      category: primitives.category,
      amount: primitives.amount,
      unit: primitives.unit,
      date: primitives.date.toISOString().slice(0, 10),
    };
  }
}
