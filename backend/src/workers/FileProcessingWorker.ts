import { App } from '../main/App';
import { AppContainer } from '../shared/infrastructure/dependency-injection/Container';
import { ICommandBus } from '../shared/application/buses/ICommandBus';
import { IConvictProps } from '../config/IConvictProps';
import { ILogger } from '../shared/application/services/contracts/ILogger';
import { IMessageConsumer } from '../shared/infrastructure/messaging/contracts/IMessageConsumer';
import { ProcessFileCommand } from '../document-processing/application/commands/objects/ProcessFileCommand';
import { ProcessFileResult } from '../document-processing/application/commands/types/ProcessFileTypes';

/**
 * Proceso separado que consume la cola. Reutiliza el MISMO contenedor que la
 * API: los mismos repositorios, el mismo storage y el mismo handler. No hay
 * una sola linea de logica de negocio duplicada aqui.
 */
export class FileProcessingWorker {
  readonly #container: AppContainer;

  readonly #consumer: IMessageConsumer;

  readonly #commandBus: ICommandBus;

  readonly #logger: ILogger;

  #isShuttingDown = false;

  private constructor(container: AppContainer) {
    this.#container = container;
    this.#consumer = container.resolve<IMessageConsumer>('messageConsumer');
    this.#commandBus = container.resolve<ICommandBus>('commandBus');
    this.#logger = container.resolve<ILogger>('logger');
  }

  public static create(): FileProcessingWorker {
    return new FileProcessingWorker(App.buildContainer('worker'));
  }

  public async start(): Promise<void> {
    const config = this.#container.resolve<IConvictProps>('config');

    this.#logger.info('Worker de procesamiento iniciado', {
      queueDriver: config.queue.driver,
      storageDriver: config.storage.driver,
      waitTimeSeconds: config.worker.pollWaitSeconds,
      batchSize: config.worker.batchSize,
    });

    this.#registerShutdownHooks();

    await this.#consumer.consume(async (message) => {
      const result = await this.#commandBus.execute<ProcessFileCommand, ProcessFileResult>(
        ProcessFileCommand.NAME,
        ProcessFileCommand.create({ uploadId: message.uploadId, fileKey: message.fileKey }),
      );

      if (result.isLeft()) {
        const metadata = result.value.getMetadata();

        // Un upload inexistente no se arregla reintentando: se ackea el mensaje.
        if (metadata.code === 'UPLOAD_NOT_FOUND') {
          this.#logger.warn('Mensaje descartado: el upload no existe', { uploadId: message.uploadId });
          return;
        }

        // El resto se propaga: el consumidor no borra el mensaje y la cola
        // lo reintenta hasta derivarlo a la DLQ.
        throw new Error(`${metadata.code}: ${metadata.message}`);
      }

      this.#logger.info('Mensaje procesado', {
        uploadId: result.value.uploadId,
        status: result.value.status,
        processedRows: result.value.processedRows,
        failedRows: result.value.failedRows,
        skipped: result.value.skipped,
      });
    });
  }

  /** Apagado ordenado: termina el mensaje en curso y no toma mas. */
  #registerShutdownHooks(): void {
    const shutdown = async (signal: string): Promise<void> => {
      if (this.#isShuttingDown) {
        return;
      }

      this.#isShuttingDown = true;
      this.#logger.info(`Senal ${signal} recibida, deteniendo el worker`);

      await this.#consumer.stop();
      process.exit(0);
    };

    process.on('SIGINT', () => void shutdown('SIGINT'));
    process.on('SIGTERM', () => void shutdown('SIGTERM'));
  }
}

void FileProcessingWorker.create()
  .start()
  .catch((error: unknown) => {
    console.error('El worker se detuvo por un error:', error);
    process.exit(1);
  });
