import { v4 as uuid } from 'uuid';

import { CreateUploadCommand } from '../objects/CreateUploadCommand';
import { CreateUploadResult } from '../types/CreateUploadTypes';
import { DomainError } from '../../../../shared/domain/errors/DomainError';
import { FileName } from '../../../domain/value-objects/FileName';
import { ICommandHandler } from '../../../../shared/application/contracts/ICommandHandler';
import { IEither, Left, Right } from '../../../../shared/domain/Either';
import { IFileStorage } from '../../../../shared/infrastructure/storage/contracts/IFileStorage';
import { ILogger } from '../../../../shared/application/services/contracts/ILogger';
import { IMessagePublisher } from '../../../../shared/infrastructure/messaging/contracts/IMessagePublisher';
import { InvalidFileError } from '../../exceptions/InvalidFileError';
import { IUploadRepository } from '../../../domain/repositories/IUploadRepository';
import { Upload } from '../../../domain/entities/Upload';

type Dependencies = {
  readonly uploadRepository: IUploadRepository;
  readonly fileStorage: IFileStorage;
  readonly messagePublisher: IMessagePublisher;
  readonly logger: ILogger;
  readonly maxBytes: number;
};

/**
 * Alta de una carga. Orden deliberado: guardar el archivo, persistir el
 * agregado y SOLO ENTONCES publicar el mensaje. Al reves el worker podria
 * tomar el mensaje antes de que exista la fila.
 */
export class CreateUploadCommandHandler implements ICommandHandler<CreateUploadCommand, CreateUploadResult> {
  readonly #dependencies: Dependencies;

  private constructor(dependencies: Dependencies) {
    this.#dependencies = dependencies;
  }

  public static create(dependencies: Dependencies): CreateUploadCommandHandler {
    return new CreateUploadCommandHandler(dependencies);
  }

  public async execute(command: CreateUploadCommand): Promise<IEither<DomainError, CreateUploadResult>> {
    const input = command.getInput();

    const fileNameOrError = FileName.create(input.fileName);
    if (fileNameOrError.isLeft()) {
      return Left.create(fileNameOrError.value);
    }

    if (input.content.length === 0) {
      return Left.create(InvalidFileError.empty(input.fileName));
    }

    if (input.content.length > this.#dependencies.maxBytes) {
      return Left.create(InvalidFileError.tooLarge(input.fileName, this.#dependencies.maxBytes));
    }

    const fileName = fileNameOrError.value;
    const uploadId = uuid();
    const fileKey = `uploads/${uploadId}/${fileName.getValue()}`;

    const fileUrl = await this.#dependencies.fileStorage.save(fileKey, input.content);

    const upload = Upload.create({
      id: uploadId,
      fileName,
      fileUrl,
      userId: input.userId,
    });

    await this.#dependencies.uploadRepository.save(upload);

    // Despues de persistir: si esto fallara, el upload queda PENDING y es
    // re-encolable, en vez de generar un mensaje huerfano.
    await this.#dependencies.messagePublisher.publish({ uploadId, fileKey });

    this.#dependencies.logger.info('Upload creado y encolado', {
      uploadId,
      fileName: fileName.getValue(),
      bytes: input.content.length,
    });

    const primitives = upload.toPrimitives();

    return Right.create({
      id: primitives.id,
      fileName: primitives.fileName,
      status: primitives.status,
      createdAt: primitives.createdAt.toISOString(),
    });
  }
}
