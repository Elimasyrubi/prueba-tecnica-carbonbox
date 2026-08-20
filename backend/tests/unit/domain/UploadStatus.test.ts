import { UploadStatus, UploadStatusEnum } from '../../../src/document-processing/domain/value-objects/UploadStatus';

describe('UploadStatus', () => {
  it('acepta los cuatro estados validos', () => {
    for (const value of Object.values(UploadStatusEnum)) {
      const result = UploadStatus.create(value);
      expect(result.isRight()).toBe(true);
    }
  });

  it('rechaza un estado desconocido', () => {
    const result = UploadStatus.create('ARCHIVED');

    expect(result.isLeft()).toBe(true);
    if (result.isLeft()) {
      expect(result.value.getMetadata().code).toBe('VALIDATION_ERROR');
    }
  });

  it('permite PENDING -> PROCESSING', () => {
    const result = UploadStatus.pending().transitionTo(UploadStatusEnum.PROCESSING);

    expect(result.isRight()).toBe(true);
    if (result.isRight()) {
      expect(result.value.getValue()).toBe(UploadStatusEnum.PROCESSING);
    }
  });

  it('permite PENDING -> FAILED (fallo antes de parsear)', () => {
    expect(UploadStatus.pending().canTransitionTo(UploadStatusEnum.FAILED)).toBe(true);
  });

  it('rechaza PENDING -> COMPLETED (hay que pasar por PROCESSING)', () => {
    const result = UploadStatus.pending().transitionTo(UploadStatusEnum.COMPLETED);

    expect(result.isLeft()).toBe(true);
    if (result.isLeft()) {
      expect(result.value.getMetadata().code).toBe('INVALID_STATUS_TRANSITION');
      expect(result.value.getMetadata().statusCode).toBe(409);
    }
  });

  it('marca COMPLETED y FAILED como terminales e inmutables', () => {
    const completed = UploadStatus.fromPrimitive(UploadStatusEnum.COMPLETED);
    const failed = UploadStatus.fromPrimitive(UploadStatusEnum.FAILED);

    expect(completed.isTerminal()).toBe(true);
    expect(failed.isTerminal()).toBe(true);
    expect(completed.transitionTo(UploadStatusEnum.PROCESSING).isLeft()).toBe(true);
    expect(failed.transitionTo(UploadStatusEnum.PROCESSING).isLeft()).toBe(true);
  });
});

describe('UploadStatus.fromPrimitive con datos corruptos', () => {
  it('degrada a FAILED en vez de construir un estado que rompa las transiciones', () => {
    const status = UploadStatus.fromPrimitive('ARCHIVED');

    expect(status.getValue()).toBe(UploadStatusEnum.FAILED);
    expect(status.isTerminal()).toBe(true);
    expect(status.canTransitionTo(UploadStatusEnum.PROCESSING)).toBe(false);
  });
});
