import { BaseController } from '../../../shared/presentation/controllers/BaseController';
import { IHttpResponse } from '../../../shared/infrastructure/http/contracts/IHttpResponse';
import { IQueryBus } from '../../../shared/application/buses/IQueryBus';
import { ListUploadsQuery } from '../../application/queries/objects/Queries';
import { PaginatedResult, UploadSummary } from '../../application/queries/types/QueryTypes';

type Dependencies = {
  readonly queryBus: IQueryBus;
};

export type ListUploadsRequest = {
  readonly page: number;
  readonly limit: number;
};

export class ListUploadsController extends BaseController {
  readonly #dependencies: Dependencies;

  private constructor(dependencies: Dependencies) {
    super();
    this.#dependencies = dependencies;
  }

  public static create(dependencies: Dependencies): ListUploadsController {
    return new ListUploadsController(dependencies);
  }

  public async handle(request: ListUploadsRequest): Promise<IHttpResponse<UploadSummary>> {
    const result = await this.#dependencies.queryBus.execute<ListUploadsQuery, PaginatedResult<UploadSummary>>(
      ListUploadsQuery.NAME,
      ListUploadsQuery.create({ page: request.page, limit: request.limit }),
    );

    if (result.isLeft()) {
      return this.fromDomainError(result.value);
    }

    return this.okPaginated(result.value);
  }
}
