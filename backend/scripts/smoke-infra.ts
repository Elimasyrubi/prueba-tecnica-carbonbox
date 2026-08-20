/**
 * Checkpoint T024: prueba que los adaptadores reales hablan con LocalStack.
 * Sube y descarga un archivo de S3, publica y consume un mensaje de SQS.
 * Uso: npx ts-node --files scripts/smoke-infra.ts
 */
import { Container } from '../src/shared/infrastructure/dependency-injection/Container';
import { DocumentProcessingModule } from '../src/document-processing/infrastructure/dependency-injection/DocumentProcessingModule';
import { IFileStorage } from '../src/shared/infrastructure/storage/contracts/IFileStorage';
import { IMessageConsumer } from '../src/shared/infrastructure/messaging/contracts/IMessageConsumer';
import { IMessagePublisher } from '../src/shared/infrastructure/messaging/contracts/IMessagePublisher';

const readStream = async (stream: NodeJS.ReadableStream): Promise<string> => {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString('utf-8');
};

const main = async (): Promise<void> => {
  const container = Container.create({ loggerName: 'smoke-infra' });
  DocumentProcessingModule.create().register(container);

  const fileStorage = container.resolve<IFileStorage>('fileStorage');
  const publisher = container.resolve<IMessagePublisher>('messagePublisher');
  const consumer = container.resolve<IMessageConsumer>('messageConsumer');

  const key = `smoke/${Date.now()}/sample.csv`;
  const uri = await fileStorage.save(key, Buffer.from('category,amount,unit,date\nElectricity,1,kWh,2024-01-01\n'));
  const content = await readStream(await fileStorage.getStream(key));

  console.error(`[storage] guardado en ${uri}`);
  console.error(`[storage] leido ${content.split('\n').length - 1} lineas`);

  await publisher.publish({ uploadId: 'smoke-upload', fileKey: key });
  console.error('[queue] mensaje publicado');

  const received = await new Promise<string>((resolvePromise, rejectPromise) => {
    const timeout = setTimeout(() => rejectPromise(new Error('timeout esperando el mensaje')), 30000);

    void consumer.consume(async (message) => {
      clearTimeout(timeout);
      await consumer.stop();
      resolvePromise(message.uploadId);
    });
  });

  console.error(`[queue] mensaje consumido y borrado: uploadId=${received}`);
  console.error('CHECKPOINT T024 OK');
  process.exit(0);
};

void main();
