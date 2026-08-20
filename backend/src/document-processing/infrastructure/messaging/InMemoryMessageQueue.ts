import { ILogger } from '../../../shared/application/services/contracts/ILogger';
import { FileProcessingMessage, IMessagePublisher } from '../../../shared/infrastructure/messaging/contracts/IMessagePublisher';
import { IMessageConsumer, MessageHandler } from '../../../shared/infrastructure/messaging/contracts/IMessageConsumer';

type Dependencies = {
  readonly logger: ILogger;
  readonly pollIntervalMs?: number;
};

/**
 * Cola en memoria: plan B sin Docker y motor de los tests de integracion.
 * Implementa los dos puertos, por lo que publisher y consumer deben ser
 * la MISMA instancia (in-process). Emula el reintento de SQS reencolando.
 */
export class InMemoryMessageQueue implements IMessagePublisher, IMessageConsumer {
  static readonly #MAX_RECEIVE_COUNT = 3;

  readonly #logger: ILogger;

  readonly #pollIntervalMs: number;

  readonly #queue: { message: FileProcessingMessage; receiveCount: number }[] = [];

  readonly #deadLetterQueue: FileProcessingMessage[] = [];

  #isRunning = false;

  private constructor(dependencies: Dependencies) {
    this.#logger = dependencies.logger;
    this.#pollIntervalMs = dependencies.pollIntervalMs ?? 1000;
  }

  public static create(dependencies: Dependencies): InMemoryMessageQueue {
    return new InMemoryMessageQueue(dependencies);
  }

  public async publish(message: FileProcessingMessage): Promise<void> {
    this.#queue.push({ message, receiveCount: 0 });
  }

  public async consume(handler: MessageHandler): Promise<void> {
    this.#isRunning = true;

    while (this.#isRunning) {
      const entry = this.#queue.shift();

      if (entry === undefined) {
        await this.#sleep(this.#pollIntervalMs);
        continue;
      }

      try {
        await handler(entry.message);
      } catch (error) {
        const receiveCount = entry.receiveCount + 1;

        if (receiveCount >= InMemoryMessageQueue.#MAX_RECEIVE_COUNT) {
          this.#deadLetterQueue.push(entry.message);
          this.#logger.error('Mensaje movido a la dead letter queue en memoria', {
            uploadId: entry.message.uploadId,
            receiveCount,
          });
        } else {
          this.#queue.push({ message: entry.message, receiveCount });
          this.#logger.warn('Mensaje reencolado tras fallo', {
            uploadId: entry.message.uploadId,
            receiveCount,
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }
    }
  }

  /** Procesa lo que haya en la cola y corta. Usado por los tests. */
  public async drain(handler: MessageHandler): Promise<void> {
    while (this.#queue.length > 0) {
      const entry = this.#queue.shift();

      if (entry !== undefined) {
        await handler(entry.message);
      }
    }
  }

  public async stop(): Promise<void> {
    this.#isRunning = false;
  }

  public size(): number {
    return this.#queue.length;
  }

  public deadLetterSize(): number {
    return this.#deadLetterQueue.length;
  }

  async #sleep(ms: number): Promise<void> {
    await new Promise((resolveSleep) => {
      setTimeout(resolveSleep, ms);
    });
  }
}
