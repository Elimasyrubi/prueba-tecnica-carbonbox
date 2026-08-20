import { FileProcessingMessage } from './IMessagePublisher';

export type MessageHandler = (message: FileProcessingMessage) => Promise<void>;

/**
 * Puerto de consumo. El contrato es: si el handler resuelve, el mensaje se
 * borra; si lanza, NO se borra y la cola lo reintenta (y termina en la DLQ).
 */
export interface IMessageConsumer {
  consume(handler: MessageHandler): Promise<void>;
  stop(): Promise<void>;
}
