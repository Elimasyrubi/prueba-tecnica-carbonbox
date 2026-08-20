import { FileName } from '../../../src/document-processing/domain/value-objects/FileName';
import { Upload } from '../../../src/document-processing/domain/entities/Upload';
import { UploadStatusEnum } from '../../../src/document-processing/domain/value-objects/UploadStatus';

const buildUpload = (): Upload => {
  const fileNameOrError = FileName.create('sample-data.csv');
  if (fileNameOrError.isLeft()) {
    throw new Error('fixture invalido');
  }

  return Upload.create({
    id: 'upload-1',
    fileName: fileNameOrError.value,
    fileUrl: 's3://carbonbox-uploads/uploads/upload-1/sample-data.csv',
    userId: 'user-123',
  });
};

const summary = {
  totalRows: 55,
  processedRows: 50,
  failedRows: 5,
  validationErrors: [{ rowNumber: 12, field: 'amount', reason: 'La cantidad debe ser mayor a cero' }],
};

describe('Upload (aggregate root)', () => {
  it('nace en PENDING sin contadores', () => {
    const primitives = buildUpload().toPrimitives();

    expect(primitives.status).toBe(UploadStatusEnum.PENDING);
    expect(primitives.totalRows).toBeNull();
    expect(primitives.processedRows).toBeNull();
    expect(primitives.errorMessage).toBeNull();
  });

  it('recorre el camino feliz PENDING -> PROCESSING -> COMPLETED', () => {
    const upload = buildUpload();

    expect(upload.markProcessing(55).isRight()).toBe(true);
    expect(upload.toPrimitives().status).toBe(UploadStatusEnum.PROCESSING);

    expect(upload.markCompleted(summary).isRight()).toBe(true);

    const primitives = upload.toPrimitives();
    expect(primitives.status).toBe(UploadStatusEnum.COMPLETED);
    expect(primitives.processedRows).toBe(50);
    expect(primitives.failedRows).toBe(5);
    expect(primitives.validationErrors).toHaveLength(1);
    expect(primitives.errorMessage).toBeNull();
  });

  it('permite fallar desde PENDING (error antes de parsear)', () => {
    const upload = buildUpload();

    expect(upload.markFailed('El archivo no existe en el storage').isRight()).toBe(true);
    expect(upload.toPrimitives().status).toBe(UploadStatusEnum.FAILED);
    expect(upload.toPrimitives().errorMessage).toBe('El archivo no existe en el storage');
  });

  it('rechaza completar sin haber pasado por PROCESSING', () => {
    const result = buildUpload().markCompleted(summary);

    expect(result.isLeft()).toBe(true);
    if (result.isLeft()) {
      expect(result.value.getMetadata().code).toBe('INVALID_STATUS_TRANSITION');
    }
  });

  it('es inmutable una vez en estado terminal', () => {
    const upload = buildUpload();
    upload.markProcessing(55);
    upload.markCompleted(summary);

    expect(upload.isTerminal()).toBe(true);
    expect(upload.markProcessing().isLeft()).toBe(true);
    expect(upload.markFailed('otro intento').isLeft()).toBe(true);
    expect(upload.toPrimitives().status).toBe(UploadStatusEnum.COMPLETED);
  });

  it('rehidrata desde primitivas conservando el estado', () => {
    const upload = buildUpload();
    upload.markProcessing(55);
    upload.markCompleted(summary);

    const rehydrated = Upload.fromPrimitives(upload.toPrimitives());

    expect(rehydrated.toPrimitives()).toEqual(upload.toPrimitives());
    expect(rehydrated.isTerminal()).toBe(true);
  });
});
