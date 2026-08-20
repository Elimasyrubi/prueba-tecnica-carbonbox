import { DeleteMessageCommand, Message, ReceiveMessageCommand, SQSClient } from '@aws-sdk/client-sqs';

import { ILogger } from '../../../shared/application/services/contracts/ILogger';
import { MessagingError } from '../../../shared/infrastructure/messaging/errors/MessagingError';
import { FileProcessingMessage } from '../../../shared/infrastructure/messaging/contracts/IMessagePublisher';
import { IMessageConsumer, MessageHandler } from '../../../shared/infrastructure/messaging/contracts/IMessageConsumer';

type Dependencies = {
  readonly sqsClient: SQSClient;
  readonly queueUrl: string;
  readonly waitTimeSeconds: number;
  readonly batchSize: number;
  readonly logger: ILogger;
};

/**
 * Consumidor con long polling. Contrato de reintentos: el mensaje se borra
 * SOLO si el handler resuelve. Si lanza, se deja vencer el visibility timeout
 * y SQS lo reentrega; tras maxReceiveCount cae en la DLQ (Redrive).
 */
export class SqsMessageConsumer implements IMessageConsumer {
  readonly #dependencies: Dependencies;

  #isRunning = false;

  private constructor(dependencies: Dependencies) {
    this.#dependencies = dependencies;
  }

  public static create(dependencies: Dependencies): SqsMessageConsumer {
    return new SqsMessageConsumer(dependencies);
  }

  public async consume(handler: MessageHandler): Promise<void> {
    this.#isRunning = true;

    while (this.#isRunning) {
      const messages = await this.#receive();

      for (const message of messages) {
        if (!this.#isRunning) {
          break;
        }

        await this.#handleMessage(message, handler);
      }
    }
  }

  public async stop(): Promise<void> {
    this.#isRunning = false;
  }

  async #receive(): Promise<readonly Message[]> {
    try {
      const response = await this.#dependencies.sqsClient.send(
        new ReceiveMessageCommand({
          QueueUrl: this.#dependencies.queueUrl,
          MaxNumberOfMessages: this.#dependencies.batchSize,
          WaitTimeSeconds: this.#dependencies.waitTimeSeconds,
        }),
      );

      return response.Messages ?? [];
    } catch (error) {
      this.#dependencies.logger.error('Fallo la recepcion de mensajes de SQS', {
        error: error instanceof Error ? error.message : String(error),
      });

      throw MessagingError.create({ operation: 'receive', cause: error });
    }
  }

  async #handleMessage(message: Message, handler: MessageHandler): Promise<void> {
    if (message.Body === undefined) {
      await this.#delete(message);
      return;
    }

    let payload: FileProcessingMessage;

    try {
      payload = JSON.parse(message.Body) as FileProcessingMessage;
    } catch {
      // Un cuerpo ilegible nunca va a mejorar con reintentos: se descarta.
      this.#dependencies.logger.error('Mensaje con cuerpo no parseable, se descarta', {
        messageId: message.MessageId,
      });
      await this.#delete(message);
      return;
    }

    try {
      await handler(payload);
      await this.#delete(message);
    } catch (error) {
      // No se borra: SQS lo reentrega y, tras maxReceiveCount, va a la DLQ.
      this.#dependencies.logger.error('El procesamiento del mensaje fallo, quedara para reintento', {
        messageId: message.MessageId,
        uploadId: payload.uploadId,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  async #delete(message: Message): Promise<void> {
    if (message.ReceiptHandle === undefined) {
      return;
    }

    try {
      await this.#dependencies.sqsClient.send(
        new DeleteMessageCommand({
          QueueUrl: this.#dependencies.queueUrl,
          ReceiptHandle: message.ReceiptHandle,
        }),
      );
    } catch (error) {
      this.#dependencies.logger.error('No se pudo borrar el mensaje de la cola', {
        messageId: message.MessageId,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
}
