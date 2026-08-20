import { MultipartFile } from '@fastify/multipart';

import { BaseController } from '../../../shared/presentation/controllers/BaseController';
import { CreateUploadCommand } from '../../application/commands/objects/CreateUploadCommand';
import { CreateUploadResult } from '../../application/commands/types/CreateUploadTypes';
import { ICommandBus } from '../../../shared/application/buses/ICommandBus';
import { IHttpResponse } from '../../../shared/infrastructure/http/contracts/IHttpResponse';
import { InvalidFileError } from '../../application/exceptions/InvalidFileError';

type Dependencies = {
  readonly commandBus: ICommandBus;
  readonly defaultUserId: string;
};

/**
 * Tipos que los navegadores y clientes HTTP mandan para un CSV. Se excluye
 * application/octet-stream a proposito: es lo que llega cuando alguien renombra
 * un binario a .csv.
 */
const ACCEPTED_MIME_TYPES = ['text/csv', 'application/csv', 'text/plain', 'application/vnd.ms-excel'];

/**
 * Controller fino: arma el command, delega y traduce el Either.
 * Sin try/catch y sin una sola regla de negocio (Art. 1 y Art. 3).
 */
export class CreateUploadController extends BaseController {
  readonly #dependencies: Dependencies;

  private constructor(dependencies: Dependencies) {
    super();
    this.#dependencies = dependencies;
  }

  public static create(dependencies: Dependencies): CreateUploadController {
    return new CreateUploadController(dependencies);
  }

  public async handle(file: MultipartFile | undefined): Promise<IHttpResponse<CreateUploadResult>> {
    if (file === undefined) {
      return this.fromDomainError(InvalidFileError.missing());
    }

    if (!ACCEPTED_MIME_TYPES.includes(file.mimetype)) {
      return this.fromDomainError(InvalidFileError.invalidMimeType(file.filename, file.mimetype));
    }

    const content = await file.toBuffer();

    const command = CreateUploadCommand.create({
      fileName: file.filename,
      content,
      userId: this.#dependencies.defaultUserId,
    });

    const result = await this.#dependencies.commandBus.execute<CreateUploadCommand, CreateUploadResult>(
      CreateUploadCommand.NAME,
      command,
    );

    if (result.isLeft()) {
      return this.fromDomainError(result.value);
    }

    return this.created(result.value);
  }
}
