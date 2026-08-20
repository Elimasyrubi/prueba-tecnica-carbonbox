import { GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { Readable } from 'stream';

import { IFileStorage } from '../../../shared/infrastructure/storage/contracts/IFileStorage';
import { StorageError } from '../../../shared/infrastructure/storage/errors/StorageError';

type Dependencies = {
  readonly s3Client: S3Client;
  readonly bucket: string;
};

/**
 * Adaptador de S3. Contra LocalStack solo cambia el endpoint del cliente:
 * el codigo es el mismo que iria a AWS real (Art. 6).
 */
export class S3FileStorage implements IFileStorage {
  readonly #dependencies: Dependencies;

  private constructor(dependencies: Dependencies) {
    this.#dependencies = dependencies;
  }

  public static create(dependencies: Dependencies): S3FileStorage {
    return new S3FileStorage(dependencies);
  }

  public async save(key: string, content: Buffer): Promise<string> {
    try {
      await this.#dependencies.s3Client.send(
        new PutObjectCommand({
          Bucket: this.#dependencies.bucket,
          Key: key,
          Body: content,
          ContentType: 'text/csv',
        }),
      );
    } catch (error) {
      throw StorageError.create({ operation: 'save', key, cause: error });
    }

    return `s3://${this.#dependencies.bucket}/${key}`;
  }

  public async getStream(key: string): Promise<Readable> {
    try {
      const response = await this.#dependencies.s3Client.send(
        new GetObjectCommand({ Bucket: this.#dependencies.bucket, Key: key }),
      );

      if (response.Body === undefined) {
        throw StorageError.create({ operation: 'getStream', key });
      }

      return response.Body as Readable;
    } catch (error) {
      if (error instanceof StorageError) {
        throw error;
      }

      throw StorageError.create({ operation: 'getStream', key, cause: error });
    }
  }

  public async exists(key: string): Promise<boolean> {
    try {
      await this.#dependencies.s3Client.send(
        new HeadObjectCommand({ Bucket: this.#dependencies.bucket, Key: key }),
      );

      return true;
    } catch {
      return false;
    }
  }
}
