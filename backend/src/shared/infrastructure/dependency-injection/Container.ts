import { asValue, AwilixContainer, createContainer, InjectionMode } from 'awilix';

import { config } from '../../../config';
import { ILogger } from '../../application/services/contracts/ILogger';
import { PinoLogger } from '../logging/PinoLogger';

export type AppContainer = AwilixContainer;

type Dependencies = {
  readonly loggerName: string;
};

/**
 * Construye el contenedor raiz con lo que comparten API y worker.
 * Los bounded contexts se registran encima con su propio modulo.
 */
export class Container {
  private constructor() {}

  public static create(dependencies: Dependencies): AppContainer {
    const container = createContainer({ injectionMode: InjectionMode.PROXY });

    const logger: ILogger = PinoLogger.create({
      level: config.logging.level,
      pretty: config.env === 'development',
      name: dependencies.loggerName,
    });

    container.register({
      config: asValue(config),
      logger: asValue(logger),
    });

    return container;
  }
}
