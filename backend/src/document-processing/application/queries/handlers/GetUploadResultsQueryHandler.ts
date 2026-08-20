import { ActivityDataSummary, PaginatedResult } from '../types/QueryTypes';
import { DomainError } from '../../../../shared/domain/errors/DomainError';
import { GetUploadResultsQuery } from '../objects/Queries';
import { IActivityDataRepository } from '../../../domain/repositories/IActivityDataRepository';
import { IEither, Left, Right } from '../../../../shared/domain/Either';
import { IQueryHandler } from '../../../../shared/application/contracts/IQueryHandler';
import { IUploadRepository } from '../../../domain/repositories/IUploadRepository';
import { UploadNotFoundError } from '../../exceptions/UploadNotFoundError';
import { UploadQueryMapper } from './UploadQueryMapper';

type Dependencies = {
  readonly uploadRepository: IUploadRepository;
  readonly activityDataRepository: IActivityDataRepository;
  readonly uploadQueryMapper: UploadQueryMapper;
};

export class GetUploadResultsQueryHandler
  implements IQueryHandler<GetUploadResultsQuery, PaginatedResult<ActivityDataSummary>>
{
  readonly #dependencies: Dependencies;

  private constructor(dependencies: Dependencies) {
    this.#dependencies = dependencies;
  }

  public static create(dependencies: Dependencies): GetUploadResultsQueryHandler {
    return new GetUploadResultsQueryHandler(dependencies);
  }

  public async execute(
    query: GetUploadResultsQuery,
  ): Promise<IEither<DomainError, PaginatedResult<ActivityDataSummary>>> {
    const input = query.getInput();

    // Distingue "upload inexistente" (404) de "upload sin filas" (lista vacia).
    const upload = await this.#dependencies.uploadRepository.findById(input.uploadId);

    if (upload === null) {
      return Left.create(UploadNotFoundError.create({ uploadId: input.uploadId }));
    }

    const result = await this.#dependencies.activityDataRepository.findByUploadIdPaginated({
      uploadId: input.uploadId,
      page: input.page,
      limit: input.limit,
    });

    return Right.create({
      data: result.activityData.map((entity) => this.#dependencies.uploadQueryMapper.toActivityDataSummary(entity)),
      total: result.total,
      page: input.page,
      limit: input.limit,
    });
  }
}
