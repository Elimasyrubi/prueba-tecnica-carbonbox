import { DomainError } from '../../../../shared/domain/errors/DomainError';
import { IEither, Right } from '../../../../shared/domain/Either';
import { IQueryHandler } from '../../../../shared/application/contracts/IQueryHandler';
import { IUploadRepository } from '../../../domain/repositories/IUploadRepository';
import { ListUploadsQuery } from '../objects/Queries';
import { PaginatedResult, UploadSummary } from '../types/QueryTypes';
import { UploadQueryMapper } from './UploadQueryMapper';

type Dependencies = {
  readonly uploadRepository: IUploadRepository;
  readonly uploadQueryMapper: UploadQueryMapper;
};

export class ListUploadsQueryHandler
  implements IQueryHandler<ListUploadsQuery, PaginatedResult<UploadSummary>>
{
  readonly #dependencies: Dependencies;

  private constructor(dependencies: Dependencies) {
    this.#dependencies = dependencies;
  }

  public static create(dependencies: Dependencies): ListUploadsQueryHandler {
    return new ListUploadsQueryHandler(dependencies);
  }

  public async execute(query: ListUploadsQuery): Promise<IEither<DomainError, PaginatedResult<UploadSummary>>> {
    const input = query.getInput();

    const result = await this.#dependencies.uploadRepository.findManyPaginated({
      page: input.page,
      limit: input.limit,
      ...(input.userId === undefined ? {} : { userId: input.userId }),
    });

    return Right.create({
      data: result.uploads.map((upload) => this.#dependencies.uploadQueryMapper.toUploadSummary(upload)),
      total: result.total,
      page: input.page,
      limit: input.limit,
    });
  }
}
