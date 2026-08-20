import { asFunction, asValue } from 'awilix';

import { AppContainer, Container } from '../shared/infrastructure/dependency-injection/Container';
import { CommandBus } from '../shared/application/buses/CommandBus';
import { CreateUploadCommand } from '../document-processing/application/commands/objects/CreateUploadCommand';
import { CreateUploadCommandHandler } from '../document-processing/application/commands/handlers/CreateUploadCommandHandler';
import { CreateUploadController } from '../document-processing/presentation/controllers/CreateUploadController';
import { CsvParserService } from '../document-processing/application/services/CsvParserService';
import { DocumentProcessingModule } from '../document-processing/infrastructure/dependency-injection/DocumentProcessingModule';
import { DocumentProcessingRoutes } from '../document-processing/presentation/routes/DocumentProcessingRoutes';
import { ErrorHandler } from '../shared/infrastructure/http/ErrorHandler';
import { FastifyServer } from '../shared/infrastructure/server/FastifyServer';
import { GetUploadByIdController } from '../document-processing/presentation/controllers/GetUploadByIdController';
import { GetUploadByIdQueryHandler } from '../document-processing/application/queries/handlers/GetUploadByIdQueryHandler';
import { GetUploadResultsController } from '../document-processing/presentation/controllers/GetUploadResultsController';
import { GetUploadResultsQueryHandler } from '../document-processing/application/queries/handlers/GetUploadResultsQueryHandler';
import { GetUploadStatsController } from '../document-processing/presentation/controllers/GetUploadStatsController';
import { GetUploadStatsQueryHandler } from '../document-processing/application/queries/handlers/GetUploadStatsQueryHandler';
import { IConvictProps } from '../config/IConvictProps';
import { ListUploadsController } from '../document-processing/presentation/controllers/ListUploadsController';
import { ListUploadsQueryHandler } from '../document-processing/application/queries/handlers/ListUploadsQueryHandler';
import { ProcessFileCommand } from '../document-processing/application/commands/objects/ProcessFileCommand';
import { ProcessFileCommandHandler } from '../document-processing/application/commands/handlers/ProcessFileCommandHandler';
import { QueryBus } from '../shared/application/buses/QueryBus';
import { UploadQueryMapper } from '../document-processing/application/queries/handlers/UploadQueryMapper';
import {
  GetUploadByIdQuery,
  GetUploadResultsQuery,
  GetUploadStatsQuery,
  ListUploadsQuery,
} from '../document-processing/application/queries/objects/Queries';

/** Usuario fijo: la prueba no pide autenticacion (spec seccion 7). */
export const DEFAULT_USER_ID = 'user-123';

/**
 * Composicion de la aplicacion: arma el contenedor, registra handlers en los
 * buses y monta las rutas. El worker reutiliza este mismo cableado.
 */
export class App {
  readonly #container: AppContainer;

  readonly #server: FastifyServer;

  private constructor(container: AppContainer, server: FastifyServer) {
    this.#container = container;
    this.#server = server;
  }

  public static create(): App {
    const container = App.buildContainer('api');

    const server = FastifyServer.create({
      config: container.resolve<IConvictProps>('config'),
      logger: container.resolve('logger'),
      errorHandler: container.resolve<ErrorHandler>('errorHandler'),
    });

    return new App(container, server);
  }

  /** Contenedor completo: infraestructura + application + presentation. */
  public static buildContainer(loggerName: string): AppContainer {
    const container = Container.create({ loggerName });

    DocumentProcessingModule.create().register(container);

    const config = container.resolve<IConvictProps>('config');

    container.register({
      errorHandler: asFunction(() =>
        ErrorHandler.create({
          logger: container.resolve('logger'),
          exposeInternalDetails: config.env !== 'production',
        }),
      ).singleton(),
      uploadQueryMapper: asFunction(() => UploadQueryMapper.create()).singleton(),
      csvParserService: asFunction(() =>
        CsvParserService.create({
          maxRows: config.upload.maxRows,
          chunkSize: config.worker.insertChunkSize,
          maxErrorsStored: config.worker.maxValidationErrorsStored,
        }),
      ).singleton(),
      defaultUserId: asValue(DEFAULT_USER_ID),
    });

    App.#registerHandlers(container, config);
    App.#registerControllers(container);

    return container;
  }

  public async start(): Promise<void> {
    await this.#server.prepare();

    DocumentProcessingRoutes.create().register(this.#server.getInstance(), this.#container);

    await this.#server.start();
  }

  public async stop(): Promise<void> {
    await this.#server.stop();
  }

  public getContainer(): AppContainer {
    return this.#container;
  }

  public getServer(): FastifyServer {
    return this.#server;
  }

  static #registerHandlers(container: AppContainer, config: IConvictProps): void {
    container.register({
      createUploadCommandHandler: asFunction(() =>
        CreateUploadCommandHandler.create({
          uploadRepository: container.resolve('uploadRepository'),
          fileStorage: container.resolve('fileStorage'),
          messagePublisher: container.resolve('messagePublisher'),
          logger: container.resolve('logger'),
          maxBytes: config.upload.maxBytes,
        }),
      ).singleton(),
      processFileCommandHandler: asFunction(() =>
        ProcessFileCommandHandler.create({
          uploadRepository: container.resolve('uploadRepository'),
          activityDataRepository: container.resolve('activityDataRepository'),
          fileStorage: container.resolve('fileStorage'),
          csvParserService: container.resolve('csvParserService'),
          logger: container.resolve('logger'),
          maxValidationErrorsStored: config.worker.maxValidationErrorsStored,
        }),
      ).singleton(),
      getUploadByIdQueryHandler: asFunction(() =>
        GetUploadByIdQueryHandler.create({
          uploadRepository: container.resolve('uploadRepository'),
          uploadQueryMapper: container.resolve('uploadQueryMapper'),
        }),
      ).singleton(),
      listUploadsQueryHandler: asFunction(() =>
        ListUploadsQueryHandler.create({
          uploadRepository: container.resolve('uploadRepository'),
          uploadQueryMapper: container.resolve('uploadQueryMapper'),
        }),
      ).singleton(),
      getUploadResultsQueryHandler: asFunction(() =>
        GetUploadResultsQueryHandler.create({
          uploadRepository: container.resolve('uploadRepository'),
          activityDataRepository: container.resolve('activityDataRepository'),
          uploadQueryMapper: container.resolve('uploadQueryMapper'),
        }),
      ).singleton(),
      getUploadStatsQueryHandler: asFunction(() =>
        GetUploadStatsQueryHandler.create({
          uploadRepository: container.resolve('uploadRepository'),
        }),
      ).singleton(),
      commandBus: asFunction(() => {
        const bus = CommandBus.create();
        bus.register(CreateUploadCommand.NAME, container.resolve('createUploadCommandHandler'));
        bus.register(ProcessFileCommand.NAME, container.resolve('processFileCommandHandler'));
        return bus;
      }).singleton(),
      queryBus: asFunction(() => {
        const bus = QueryBus.create();
        bus.register(GetUploadByIdQuery.NAME, container.resolve('getUploadByIdQueryHandler'));
        bus.register(ListUploadsQuery.NAME, container.resolve('listUploadsQueryHandler'));
        bus.register(GetUploadResultsQuery.NAME, container.resolve('getUploadResultsQueryHandler'));
        bus.register(GetUploadStatsQuery.NAME, container.resolve('getUploadStatsQueryHandler'));
        return bus;
      }).singleton(),
    });
  }

  static #registerControllers(container: AppContainer): void {
    container.register({
      createUploadController: asFunction(() =>
        CreateUploadController.create({
          commandBus: container.resolve('commandBus'),
          defaultUserId: container.resolve('defaultUserId'),
        }),
      ).singleton(),
      getUploadByIdController: asFunction(() =>
        GetUploadByIdController.create({ queryBus: container.resolve('queryBus') }),
      ).singleton(),
      listUploadsController: asFunction(() =>
        ListUploadsController.create({ queryBus: container.resolve('queryBus') }),
      ).singleton(),
      getUploadResultsController: asFunction(() =>
        GetUploadResultsController.create({ queryBus: container.resolve('queryBus') }),
      ).singleton(),
      getUploadStatsController: asFunction(() =>
        GetUploadStatsController.create({ queryBus: container.resolve('queryBus') }),
      ).singleton(),
    });
  }
}
