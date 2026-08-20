import { ActivityDataSummary, PaginatedResult } from '../../application/queries/types/QueryTypes';
import { BaseController } from '../../../shared/presentation/controllers/BaseController';
import { GetUploadResultsQuery } from '../../application/queries/objects/Queries';
import { IHttpResponse } from '../../../shared/infrastructure/http/contracts/IHttpResponse';
import { IQueryBus } from '../../../shared/application/buses/IQueryBus';

type Dependencies = {
  readonly queryBus: IQueryBus;
};

export type GetUploadResultsRequest = {
  readonly uploadId: string;
  readonly page: number;
  readonly limit: number;
};

export class GetUploadResultsController extends BaseController {
  readonly #dependencies: Dependencies;

  private constructor(dependencies: Dependencies) {
    super();
    this.#dependencies = dependencies;
  }

  public static create(dependencies: Dependencies): GetUploadResultsController {
    return new GetUploadResultsController(dependencies);
  }

  public async handle(request: GetUploadResultsRequest): Promise<IHttpResponse<ActivityDataSummary>> {
    const result = await this.#dependencies.queryBus.execute<
      GetUploadResultsQuery,
      PaginatedResult<ActivityDataSummary>
    >(
      GetUploadResultsQuery.NAME,
      GetUploadResultsQuery.create({
        uploadId: request.uploadId,
        page: request.page,
        limit: request.limit,
      }),
    );

    if (result.isLeft()) {
      return this.fromDomainError(result.value);
    }

    return this.okPaginated(result.value);
  }
}
