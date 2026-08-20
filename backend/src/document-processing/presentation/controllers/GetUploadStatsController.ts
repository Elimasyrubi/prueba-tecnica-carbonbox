import { BaseController } from '../../../shared/presentation/controllers/BaseController';
import { GetUploadStatsQuery } from '../../application/queries/objects/Queries';
import { IHttpResponse } from '../../../shared/infrastructure/http/contracts/IHttpResponse';
import { IQueryBus } from '../../../shared/application/buses/IQueryBus';
import { UploadStatsResult } from '../../application/queries/types/QueryTypes';

type Dependencies = {
  readonly queryBus: IQueryBus;
};

export class GetUploadStatsController extends BaseController {
  readonly #dependencies: Dependencies;

  private constructor(dependencies: Dependencies) {
    super();
    this.#dependencies = dependencies;
  }

  public static create(dependencies: Dependencies): GetUploadStatsController {
    return new GetUploadStatsController(dependencies);
  }

  public async handle(): Promise<IHttpResponse<UploadStatsResult>> {
    const result = await this.#dependencies.queryBus.execute<GetUploadStatsQuery, UploadStatsResult>(
      GetUploadStatsQuery.NAME,
      GetUploadStatsQuery.create(),
    );

    if (result.isLeft()) {
      return this.fromDomainError(result.value);
    }

    return this.ok(result.value);
  }
}
