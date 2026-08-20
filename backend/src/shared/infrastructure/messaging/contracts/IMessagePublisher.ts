/** Mensaje que viaja por la cola hacia el worker de procesamiento. */
export type FileProcessingMessage = {
  readonly uploadId: string;
  readonly fileKey: string;
};

/** Puerto de publicacion. Implementaciones: SQS (LocalStack o AWS) o memoria. */
export interface IMessagePublisher {
  publish(message: FileProcessingMessage): Promise<void>;
}
