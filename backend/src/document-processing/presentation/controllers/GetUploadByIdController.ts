import { BaseController } from '../../../shared/presentation/controllers/BaseController';
import { GetUploadByIdQuery } from '../../application/queries/objects/Queries';
import { IHttpResponse } from '../../../shared/infrastructure/http/contracts/IHttpResponse';
import { IQueryBus } from '../../../shared/application/buses/IQueryBus';
import { UploadSummary } from '../../application/queries/types/QueryTypes';

type Dependencies = {
  readonly queryBus: IQueryBus;
};

export class GetUploadByIdController extends BaseController {
  readonly #dependencies: Dependencies;

  private constructor(dependencies: Dependencies) {
    super();
    this.#dependencies = dependencies;
  }

  public static create(dependencies: Dependencies): GetUploadByIdController {
    return new GetUploadByIdController(dependencies);
  }

  public async handle(uploadId: string): Promise<IHttpResponse<UploadSummary>> {
    const result = await this.#dependencies.queryBus.execute<GetUploadByIdQuery, UploadSummary>(
      GetUploadByIdQuery.NAME,
      GetUploadByIdQuery.create(uploadId),
    );

    if (result.isLeft()) {
      return this.fromDomainError(result.value);
    }

    return this.ok(result.value);
  }
}
