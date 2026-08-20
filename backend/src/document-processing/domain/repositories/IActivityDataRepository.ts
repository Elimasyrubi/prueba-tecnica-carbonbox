import { ActivityData } from '../entities/ActivityData';

export type ActivityDataPaginationCriteria = {
  readonly uploadId: string;
  readonly page: number;
  readonly limit: number;
};

export type PaginatedActivityData = {
  readonly activityData: readonly ActivityData[];
  readonly total: number;
};

/** Puerto de persistencia de las filas procesadas de un upload. */
export interface IActivityDataRepository {
  /**
   * Inserta un lote ignorando duplicados por (uploadId, rowNumber).
   * Esa clave hace idempotente el reprocesamiento de un mensaje SQS.
   * Devuelve la cantidad realmente insertada.
   */
  saveMany(activityData: readonly ActivityData[]): Promise<number>;
  findByUploadIdPaginated(criteria: ActivityDataPaginationCriteria): Promise<PaginatedActivityData>;
  countByUploadId(uploadId: string): Promise<number>;
}
