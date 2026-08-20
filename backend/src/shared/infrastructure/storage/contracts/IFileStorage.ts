import { Readable } from 'stream';

/**
 * Puerto de almacenamiento de archivos. Implementaciones: S3 (LocalStack o AWS)
 * y filesystem local. Se elige por STORAGE_DRIVER (Art. 6).
 */
export interface IFileStorage {
  /** Guarda el contenido bajo la clave dada y devuelve su URI. */
  save(key: string, content: Buffer): Promise<string>;
  /** Devuelve un stream de lectura para procesar el archivo sin cargarlo en memoria. */
  getStream(key: string): Promise<Readable>;
  exists(key: string): Promise<boolean>;
}
