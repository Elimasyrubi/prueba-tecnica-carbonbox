export type Environment = 'development' | 'test' | 'staging' | 'production';

export type StorageDriver = 's3' | 'local';

export type QueueDriver = 'sqs' | 'memory';

export interface IConvictProps {
  readonly env: Environment;
  readonly server: {
    readonly port: number;
    readonly host: string;
    readonly cors: {
      readonly origin: string;
    };
    readonly swagger: {
      readonly enabled: boolean;
      readonly routePrefix: string;
    };
  };
  readonly database: {
    readonly url: string;
  };
  readonly storage: {
    readonly driver: StorageDriver;
    readonly localPath: string;
    readonly s3Bucket: string;
  };
  readonly queue: {
    readonly driver: QueueDriver;
    readonly url: string;
  };
  readonly aws: {
    readonly region: string;
    readonly endpoint: string;
    readonly accessKeyId: string;
    readonly secretAccessKey: string;
  };
  readonly upload: {
    readonly maxBytes: number;
    readonly maxRows: number;
  };
  readonly worker: {
    readonly pollWaitSeconds: number;
    readonly batchSize: number;
    readonly insertChunkSize: number;
    readonly maxValidationErrorsStored: number;
  };
  readonly logging: {
    readonly level: string;
  };
}
