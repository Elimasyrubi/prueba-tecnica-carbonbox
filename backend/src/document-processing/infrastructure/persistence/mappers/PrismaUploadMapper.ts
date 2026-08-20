import { Prisma, Upload as PrismaUpload } from '@prisma/client';

import { Upload, UploadPrimitives, ValidationErrorDetail } from '../../../domain/entities/Upload';

/**
 * Traduce entre el modelo de Prisma y el agregado de dominio.
 * Es el unico punto donde el tipo de Prisma cruza hacia adentro (Art. 4).
 */
export class PrismaUploadMapper {
  private constructor() {}

  public static create(): PrismaUploadMapper {
    return new PrismaUploadMapper();
  }

  public toDomain(model: PrismaUpload): Upload {
    return Upload.fromPrimitives({
      id: model.id,
      fileName: model.fileName,
      fileUrl: model.fileUrl,
      status: model.status,
      userId: model.userId,
      totalRows: model.totalRows,
      processedRows: model.processedRows,
      failedRows: model.failedRows,
      errorMessage: model.errorMessage,
      validationErrors: this.#toValidationErrors(model.validationErrors),
      createdAt: model.createdAt,
      updatedAt: model.updatedAt,
    });
  }

  public toPersistence(upload: Upload): Prisma.UploadUncheckedCreateInput {
    const primitives: UploadPrimitives = upload.toPrimitives();

    return {
      id: primitives.id,
      fileName: primitives.fileName,
      fileUrl: primitives.fileUrl,
      status: primitives.status,
      userId: primitives.userId,
      totalRows: primitives.totalRows,
      processedRows: primitives.processedRows,
      failedRows: primitives.failedRows,
      errorMessage: primitives.errorMessage,
      validationErrors:
        primitives.validationErrors === null
          ? Prisma.DbNull
          : (primitives.validationErrors as unknown as Prisma.InputJsonValue),
      createdAt: primitives.createdAt,
      updatedAt: primitives.updatedAt,
    };
  }

  #toValidationErrors(value: Prisma.JsonValue | null): readonly ValidationErrorDetail[] | null {
    if (value === null || !Array.isArray(value)) {
      return null;
    }

    return value as unknown as readonly ValidationErrorDetail[];
  }
}
