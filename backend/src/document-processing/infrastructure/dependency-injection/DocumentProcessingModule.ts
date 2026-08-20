import { asFunction, asValue } from 'awilix';
import { S3Client } from '@aws-sdk/client-s3';
import { SQSClient } from '@aws-sdk/client-sqs';

import { AppContainer } from '../../../shared/infrastructure/dependency-injection/Container';
import { IConvictProps } from '../../../config/IConvictProps';
import { ILogger } from '../../../shared/application/services/contracts/ILogger';
import { InMemoryMessageQueue } from '../messaging/InMemoryMessageQueue';
import { LocalFileStorage } from '../storage/LocalFileStorage';
import { PrismaActivityDataMapper } from '../persistence/mappers/PrismaActivityDataMapper';
import { PrismaActivityDataRepository } from '../persistence/repositories/PrismaActivityDataRepository';
import { PrismaClientFactory } from '../persistence/PrismaClientFactory';
import { PrismaUploadMapper } from '../persistence/mappers/PrismaUploadMapper';
import { PrismaUploadRepository } from '../persistence/repositories/PrismaUploadRepository';
import { S3FileStorage } from '../storage/S3FileStorage';
import { SqsMessageConsumer } from '../messaging/SqsMessageConsumer';
import { SqsMessagePublisher } from '../messaging/SqsMessagePublisher';

/**
 * Modulo DI del bounded context. Aqui se decide, por configuracion, que
 * implementacion de cada puerto se usa (Art. 6): s3|local y sqs|memory.
 * El resto del sistema solo conoce las interfaces.
 */
export class DocumentProcessingModule {
  private constructor() {}

  public static create(): DocumentProcessingModule {
    return new DocumentProcessingModule();
  }

  public register(container: AppContainer): void {
    const config = container.resolve<IConvictProps>('config');
    const logger = container.resolve<ILogger>('logger');

    this.#registerPersistence(container, config);
    this.#registerStorage(container, config);
    this.#registerMessaging(container, config, logger);
  }

  #registerPersistence(container: AppContainer, config: IConvictProps): void {
    container.register({
      prismaClientFactory: asFunction(() =>
        PrismaClientFactory.create({ databaseUrl: config.database.url }),
      ).singleton(),
      uploadMapper: asFunction(() => PrismaUploadMapper.create()).singleton(),
      activityDataMapper: asFunction(() => PrismaActivityDataMapper.create()).singleton(),
      uploadRepository: asFunction(() =>
        PrismaUploadRepository.create({
          prismaClientFactory: container.resolve('prismaClientFactory'),
          uploadMapper: container.resolve('uploadMapper'),
        }),
      ).singleton(),
      activityDataRepository: asFunction(() =>
        PrismaActivityDataRepository.create({
          prismaClientFactory: container.resolve('prismaClientFactory'),
          activityDataMapper: container.resolve('activityDataMapper'),
        }),
      ).singleton(),
    });
  }

  /**
   * Con exactOptionalPropertyTypes no se puede pasar `endpoint: undefined`,
   * asi que solo se incluye la clave cuando hay endpoint configurado
   * (vacio = AWS real, con valor = LocalStack).
   */
  static #buildAwsClientConfig(config: IConvictProps): {
    region: string;
    credentials: { accessKeyId: string; secretAccessKey: string };
    endpoint?: string;
  } {
    return {
      region: config.aws.region,
      credentials: {
        accessKeyId: config.aws.accessKeyId,
        secretAccessKey: config.aws.secretAccessKey,
      },
      ...(config.aws.endpoint === '' ? {} : { endpoint: config.aws.endpoint }),
    };
  }

  #registerStorage(container: AppContainer, config: IConvictProps): void {
    if (config.storage.driver === 'local') {
      container.register({
        fileStorage: asFunction(() => LocalFileStorage.create({ basePath: config.storage.localPath })).singleton(),
      });
      return;
    }

    container.register({
      s3Client: asValue(
        new S3Client({ ...DocumentProcessingModule.#buildAwsClientConfig(config), forcePathStyle: true }),
      ),
      fileStorage: asFunction(() =>
        S3FileStorage.create({
          s3Client: container.resolve('s3Client'),
          bucket: config.storage.s3Bucket,
        }),
      ).singleton(),
    });
  }

  #registerMessaging(container: AppContainer, config: IConvictProps, logger: ILogger): void {
    if (config.queue.driver === 'memory') {
      // Publisher y consumer deben ser la MISMA instancia: la cola vive en el proceso.
      const inMemoryQueue = InMemoryMessageQueue.create({ logger });

      container.register({
        messageQueue: asValue(inMemoryQueue),
        messagePublisher: asValue(inMemoryQueue),
        messageConsumer: asValue(inMemoryQueue),
      });
      return;
    }

    container.register({
      sqsClient: asValue(new SQSClient(DocumentProcessingModule.#buildAwsClientConfig(config))),
      messagePublisher: asFunction(() =>
        SqsMessagePublisher.create({
          sqsClient: container.resolve('sqsClient'),
          queueUrl: config.queue.url,
        }),
      ).singleton(),
      messageConsumer: asFunction(() =>
        SqsMessageConsumer.create({
          sqsClient: container.resolve('sqsClient'),
          queueUrl: config.queue.url,
          waitTimeSeconds: config.worker.pollWaitSeconds,
          batchSize: config.worker.batchSize,
          logger,
        }),
      ).singleton(),
    });
  }
}
