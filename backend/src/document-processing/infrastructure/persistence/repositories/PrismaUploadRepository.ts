import { PrismaClientFactory } from '../PrismaClientFactory';
import { PrismaUploadMapper } from '../mappers/PrismaUploadMapper';
import { Upload } from '../../../domain/entities/Upload';
import { UploadStatusEnum } from '../../../domain/value-objects/UploadStatus';
import {
  IUploadRepository,
  PaginatedUploads,
  PaginationCriteria,
  UploadStatusCounts,
} from '../../../domain/repositories/IUploadRepository';

type Dependencies = {
  readonly prismaClientFactory: PrismaClientFactory;
  readonly uploadMapper: PrismaUploadMapper;
};

export class PrismaUploadRepository implements IUploadRepository {
  readonly #dependencies: Dependencies;

  private constructor(dependencies: Dependencies) {
    this.#dependencies = dependencies;
  }

  public static create(dependencies: Dependencies): PrismaUploadRepository {
    return new PrismaUploadRepository(dependencies);
  }

  /** Upsert: el agregado no distingue alta de actualizacion, el repositorio si. */
  public async save(upload: Upload): Promise<void> {
    const data = this.#dependencies.uploadMapper.toPersistence(upload);

    await this.#client().upload.upsert({
      where: { id: data.id },
      create: data,
      update: data,
    });
  }

  public async findById(id: string): Promise<Upload | null> {
    const model = await this.#client().upload.findUnique({ where: { id } });

    return model === null ? null : this.#dependencies.uploadMapper.toDomain(model);
  }

  public async findManyPaginated(criteria: PaginationCriteria): Promise<PaginatedUploads> {
    const where = criteria.userId === undefined ? {} : { userId: criteria.userId };

    const [models, total] = await Promise.all([
      this.#client().upload.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (criteria.page - 1) * criteria.limit,
        take: criteria.limit,
      }),
      this.#client().upload.count({ where }),
    ]);

    return {
      uploads: models.map((model) => this.#dependencies.uploadMapper.toDomain(model)),
      total,
    };
  }

  public async countByStatus(userId?: string): Promise<UploadStatusCounts> {
    const where = userId === undefined ? {} : { userId };

    const grouped = await this.#client().upload.groupBy({
      by: ['status'],
      where,
      _count: { _all: true },
    });

    const counts: Record<UploadStatusEnum, number> = {
      [UploadStatusEnum.PENDING]: 0,
      [UploadStatusEnum.PROCESSING]: 0,
      [UploadStatusEnum.COMPLETED]: 0,
      [UploadStatusEnum.FAILED]: 0,
    };

    let total = 0;

    for (const row of grouped) {
      const status = row.status as UploadStatusEnum;
      const count = row._count._all;

      if (status in counts) {
        counts[status] = count;
      }

      total += count;
    }

    return { ...counts, total };
  }

  #client() {
    return this.#dependencies.prismaClientFactory.getClient();
  }
}
