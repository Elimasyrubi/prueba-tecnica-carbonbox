import { Readable } from 'stream';

import { CreateUploadCommand } from '../../../src/document-processing/application/commands/objects/CreateUploadCommand';
import { CreateUploadCommandHandler } from '../../../src/document-processing/application/commands/handlers/CreateUploadCommandHandler';
import { FileProcessingMessage } from '../../../src/shared/infrastructure/messaging/contracts/IMessagePublisher';
import { IFileStorage } from '../../../src/shared/infrastructure/storage/contracts/IFileStorage';
import { ILogger } from '../../../src/shared/application/services/contracts/ILogger';
import { Upload } from '../../../src/document-processing/domain/entities/Upload';
import {
  IUploadRepository,
  PaginatedUploads,
  UploadStatusCounts,
} from '../../../src/document-processing/domain/repositories/IUploadRepository';

class FakeUploadRepository implements IUploadRepository {
  public readonly saved: Upload[] = [];

  public async save(upload: Upload): Promise<void> {
    this.saved.push(upload);
  }

  public async findById(): Promise<Upload | null> {
    return null;
  }

  public async findManyPaginated(): Promise<PaginatedUploads> {
    return { uploads: [], total: 0 };
  }

  public async countByStatus(): Promise<UploadStatusCounts> {
    return { PENDING: 0, PROCESSING: 0, COMPLETED: 0, FAILED: 0, total: 0 };
  }
}

class FakeFileStorage implements IFileStorage {
  public readonly saved: { key: string; size: number }[] = [];

  public async save(key: string, content: Buffer): Promise<string> {
    this.saved.push({ key, size: content.length });
    return `s3://bucket/${key}`;
  }

  public async getStream(): Promise<Readable> {
    return Readable.from(['']);
  }

  public async exists(): Promise<boolean> {
    return true;
  }
}

class FakePublisher {
  public readonly published: FileProcessingMessage[] = [];

  public async publish(message: FileProcessingMessage): Promise<void> {
    this.published.push(message);
  }
}

const silentLogger: ILogger = {
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
  debug: () => undefined,
};

const buildHandler = () => {
  const uploadRepository = new FakeUploadRepository();
  const fileStorage = new FakeFileStorage();
  const messagePublisher = new FakePublisher();

  const handler = CreateUploadCommandHandler.create({
    uploadRepository,
    fileStorage,
    messagePublisher,
    logger: silentLogger,
    maxBytes: 1024,
  });

  return { handler, uploadRepository, fileStorage, messagePublisher };
};

const CSV = Buffer.from('category,amount,unit,date\nElectricity,1,kWh,2024-01-01\n');

describe('CreateUploadCommandHandler', () => {
  it('guarda el archivo, persiste el upload en PENDING y publica el mensaje', async () => {
    const { handler, uploadRepository, fileStorage, messagePublisher } = buildHandler();

    const result = await handler.execute(
      CreateUploadCommand.create({ fileName: 'datos.csv', content: CSV, userId: 'user-123' }),
    );

    expect(result.isRight()).toBe(true);
    if (result.isRight()) {
      expect(result.value.status).toBe('PENDING');
    }

    expect(fileStorage.saved).toHaveLength(1);
    expect(uploadRepository.saved).toHaveLength(1);
    expect(messagePublisher.published).toHaveLength(1);
    expect(messagePublisher.published[0]?.fileKey).toBe(fileStorage.saved[0]?.key);
  });

  it('publica el mensaje DESPUES de persistir, nunca antes', async () => {
    const { handler, uploadRepository, messagePublisher } = buildHandler();
    const order: string[] = [];

    const originalSave = uploadRepository.save.bind(uploadRepository);
    uploadRepository.save = async (upload: Upload) => {
      order.push('save');
      await originalSave(upload);
    };

    const originalPublish = messagePublisher.publish.bind(messagePublisher);
    messagePublisher.publish = async (message: FileProcessingMessage) => {
      order.push('publish');
      await originalPublish(message);
    };

    await handler.execute(CreateUploadCommand.create({ fileName: 'datos.csv', content: CSV, userId: 'user-123' }));

    expect(order).toEqual(['save', 'publish']);
  });

  it('rechaza archivos que no son csv sin tocar storage ni cola', async () => {
    const { handler, fileStorage, messagePublisher } = buildHandler();

    const result = await handler.execute(
      CreateUploadCommand.create({ fileName: 'datos.xlsx', content: CSV, userId: 'user-123' }),
    );

    expect(result.isLeft()).toBe(true);
    if (result.isLeft()) {
      expect(result.value.getMetadata().code).toBe('INVALID_FILE_TYPE');
      expect(result.value.getMetadata().statusCode).toBe(400);
    }
    expect(fileStorage.saved).toHaveLength(0);
    expect(messagePublisher.published).toHaveLength(0);
  });

  it('rechaza archivos vacios', async () => {
    const { handler } = buildHandler();

    const result = await handler.execute(
      CreateUploadCommand.create({ fileName: 'datos.csv', content: Buffer.alloc(0), userId: 'user-123' }),
    );

    expect(result.isLeft()).toBe(true);
    if (result.isLeft()) {
      expect(result.value.getMetadata().code).toBe('EMPTY_FILE');
    }
  });

  it('rechaza archivos que superan el tamano maximo', async () => {
    const { handler } = buildHandler();

    const result = await handler.execute(
      CreateUploadCommand.create({ fileName: 'datos.csv', content: Buffer.alloc(2048), userId: 'user-123' }),
    );

    expect(result.isLeft()).toBe(true);
    if (result.isLeft()) {
      expect(result.value.getMetadata().code).toBe('FILE_TOO_LARGE');
    }
  });
});
