import { ActivityData } from '../../../domain/entities/ActivityData';
import { PrismaActivityDataMapper } from '../mappers/PrismaActivityDataMapper';
import { PrismaClientFactory } from '../PrismaClientFactory';
import {
  ActivityDataPaginationCriteria,
  IActivityDataRepository,
  PaginatedActivityData,
} from '../../../domain/repositories/IActivityDataRepository';

type Dependencies = {
  readonly prismaClientFactory: PrismaClientFactory;
  readonly activityDataMapper: PrismaActivityDataMapper;
};

export class PrismaActivityDataRepository implements IActivityDataRepository {
  readonly #dependencies: Dependencies;

  private constructor(dependencies: Dependencies) {
    this.#dependencies = dependencies;
  }

  public static create(dependencies: Dependencies): PrismaActivityDataRepository {
    return new PrismaActivityDataRepository(dependencies);
  }

  /**
   * skipDuplicates apoyado en @@unique([uploadId, rowNumber]): si SQS reentrega
   * el mismo mensaje, las filas ya insertadas se ignoran en vez de duplicarse.
   */
  public async saveMany(activityData: readonly ActivityData[]): Promise<number> {
    if (activityData.length === 0) {
      return 0;
    }

    const result = await this.#client().activityData.createMany({
      data: activityData.map((entity) => this.#dependencies.activityDataMapper.toPersistence(entity)),
      skipDuplicates: true,
    });

    return result.count;
  }

  public async findByUploadIdPaginated(
    criteria: ActivityDataPaginationCriteria,
  ): Promise<PaginatedActivityData> {
    const where = { uploadId: criteria.uploadId };

    const [models, total] = await Promise.all([
      this.#client().activityData.findMany({
        where,
        orderBy: { rowNumber: 'asc' },
        skip: (criteria.page - 1) * criteria.limit,
        take: criteria.limit,
      }),
      this.#client().activityData.count({ where }),
    ]);

    return {
      activityData: models.map((model) => this.#dependencies.activityDataMapper.toDomain(model)),
      total,
    };
  }

  public async countByUploadId(uploadId: string): Promise<number> {
    return this.#client().activityData.count({ where: { uploadId } });
  }

  #client() {
    return this.#dependencies.prismaClientFactory.getClient();
  }
}
