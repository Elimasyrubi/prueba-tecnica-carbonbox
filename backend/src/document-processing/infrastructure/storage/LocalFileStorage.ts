import { createReadStream } from 'fs';
import { mkdir, stat, writeFile } from 'fs/promises';
import { dirname, join, resolve } from 'path';
import { Readable } from 'stream';

import { IFileStorage } from '../../../shared/infrastructure/storage/contracts/IFileStorage';
import { StorageError } from '../../../shared/infrastructure/storage/errors/StorageError';

type Dependencies = {
  readonly basePath: string;
};

/**
 * Adaptador de filesystem. Es el plan B cuando no hay Docker/LocalStack:
 * se activa con STORAGE_DRIVER=local sin tocar una linea de negocio (Art. 6).
 */
export class LocalFileStorage implements IFileStorage {
  readonly #basePath: string;

  private constructor(dependencies: Dependencies) {
    this.#basePath = resolve(dependencies.basePath);
  }

  public static create(dependencies: Dependencies): LocalFileStorage {
    return new LocalFileStorage(dependencies);
  }

  public async save(key: string, content: Buffer): Promise<string> {
    const filePath = this.#resolveKey(key);

    try {
      await mkdir(dirname(filePath), { recursive: true });
      await writeFile(filePath, content);
    } catch (error) {
      throw StorageError.create({ operation: 'save', key, cause: error });
    }

    return `file://${filePath}`;
  }

  public async getStream(key: string): Promise<Readable> {
    const filePath = this.#resolveKey(key);

    if (!(await this.exists(key))) {
      throw StorageError.create({ operation: 'getStream', key });
    }

    return createReadStream(filePath);
  }

  public async exists(key: string): Promise<boolean> {
    try {
      await stat(this.#resolveKey(key));
      return true;
    } catch {
      return false;
    }
  }

  /** Impide que una clave manipulada escape del directorio base. */
  #resolveKey(key: string): string {
    const filePath = resolve(join(this.#basePath, key));

    if (!filePath.startsWith(this.#basePath)) {
      throw StorageError.create({ operation: 'save', key });
    }

    return filePath;
  }
}
