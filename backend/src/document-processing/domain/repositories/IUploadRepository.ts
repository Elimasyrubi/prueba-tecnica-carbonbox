import { Upload } from '../entities/Upload';
import { UploadStatusEnum } from '../value-objects/UploadStatus';

export type PaginationCriteria = {
  readonly page: number;
  readonly limit: number;
  readonly userId?: string;
};

export type PaginatedUploads = {
  readonly uploads: readonly Upload[];
  readonly total: number;
};

export type UploadStatusCounts = Readonly<Record<UploadStatusEnum, number>> & {
  readonly total: number;
};

/**
 * Puerto de persistencia del agregado Upload.
 * La implementacion con Prisma vive en infrastructure (Art. 1).
 */
export interface IUploadRepository {
  save(upload: Upload): Promise<void>;
  findById(id: string): Promise<Upload | null>;
  findManyPaginated(criteria: PaginationCriteria): Promise<PaginatedUploads>;
  countByStatus(userId?: string): Promise<UploadStatusCounts>;
}
