import { DomainError } from '../../../../shared/domain/errors/DomainError';
import { GetUploadByIdQuery } from '../objects/Queries';
import { IEither, Left, Right } from '../../../../shared/domain/Either';
import { IQueryHandler } from '../../../../shared/application/contracts/IQueryHandler';
import { IUploadRepository } from '../../../domain/repositories/IUploadRepository';
import { UploadNotFoundError } from '../../exceptions/UploadNotFoundError';
import { UploadQueryMapper } from './UploadQueryMapper';
import { UploadSummary } from '../types/QueryTypes';

type Dependencies = {
  readonly uploadRepository: IUploadRepository;
  readonly uploadQueryMapper: UploadQueryMapper;
};

export class GetUploadByIdQueryHandler implements IQueryHandler<GetUploadByIdQuery, UploadSummary> {
  readonly #dependencies: Dependencies;

  private constructor(dependencies: Dependencies) {
    this.#dependencies = dependencies;
  }

  public static create(dependencies: Dependencies): GetUploadByIdQueryHandler {
    return new GetUploadByIdQueryHandler(dependencies);
  }

  public async execute(query: GetUploadByIdQuery): Promise<IEither<DomainError, UploadSummary>> {
    const upload = await this.#dependencies.uploadRepository.findById(query.getUploadId());

    if (upload === null) {
      return Left.create(UploadNotFoundError.create({ uploadId: query.getUploadId() }));
    }

    return Right.create(this.#dependencies.uploadQueryMapper.toUploadSummary(upload));
  }
}
