import { DomainError } from '../../../../shared/domain/errors/DomainError';
import { GetUploadStatsQuery } from '../objects/Queries';
import { IEither, Right } from '../../../../shared/domain/Either';
import { IQueryHandler } from '../../../../shared/application/contracts/IQueryHandler';
import { IUploadRepository } from '../../../domain/repositories/IUploadRepository';
import { UploadStatsResult } from '../types/QueryTypes';
import { UploadStatusEnum } from '../../../domain/value-objects/UploadStatus';

type Dependencies = {
  readonly uploadRepository: IUploadRepository;
};

/** Alimenta el dashboard: cuenta agrupada en la base, no en memoria. */
export class GetUploadStatsQueryHandler implements IQueryHandler<GetUploadStatsQuery, UploadStatsResult> {
  readonly #dependencies: Dependencies;

  private constructor(dependencies: Dependencies) {
    this.#dependencies = dependencies;
  }

  public static create(dependencies: Dependencies): GetUploadStatsQueryHandler {
    return new GetUploadStatsQueryHandler(dependencies);
  }

  public async execute(query: GetUploadStatsQuery): Promise<IEither<DomainError, UploadStatsResult>> {
    const counts = await this.#dependencies.uploadRepository.countByStatus(query.getUserId());

    return Right.create({
      total: counts.total,
      pending: counts[UploadStatusEnum.PENDING],
      processing: counts[UploadStatusEnum.PROCESSING],
      completed: counts[UploadStatusEnum.COMPLETED],
      failed: counts[UploadStatusEnum.FAILED],
    });
  }
}
