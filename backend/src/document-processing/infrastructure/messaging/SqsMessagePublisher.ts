import { SendMessageCommand, SQSClient } from '@aws-sdk/client-sqs';

import { MessagingError } from '../../../shared/infrastructure/messaging/errors/MessagingError';
import {
  FileProcessingMessage,
  IMessagePublisher,
} from '../../../shared/infrastructure/messaging/contracts/IMessagePublisher';

type Dependencies = {
  readonly sqsClient: SQSClient;
  readonly queueUrl: string;
};

/** Publicador contra SQS (LocalStack en dev, AWS real en produccion). */
export class SqsMessagePublisher implements IMessagePublisher {
  readonly #dependencies: Dependencies;

  private constructor(dependencies: Dependencies) {
    this.#dependencies = dependencies;
  }

  public static create(dependencies: Dependencies): SqsMessagePublisher {
    return new SqsMessagePublisher(dependencies);
  }

  public async publish(message: FileProcessingMessage): Promise<void> {
    try {
      await this.#dependencies.sqsClient.send(
        new SendMessageCommand({
          QueueUrl: this.#dependencies.queueUrl,
          MessageBody: JSON.stringify(message),
        }),
      );
    } catch (error) {
      throw MessagingError.create({ operation: 'publish', cause: error });
    }
  }
}
