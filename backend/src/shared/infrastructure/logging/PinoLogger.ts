import pino, { Logger } from 'pino';

import { ILogger, LogContext } from '../../application/services/contracts/ILogger';

type Dependencies = {
  readonly level: string;
  readonly pretty: boolean;
  readonly name: string;
};

/** Implementacion de ILogger con pino. Logging estructurado en JSON. */
export class PinoLogger implements ILogger {
  readonly #logger: Logger;

  private constructor(dependencies: Dependencies) {
    this.#logger = pino({
      name: dependencies.name,
      level: dependencies.level,
      ...(dependencies.pretty
        ? { transport: { target: 'pino-pretty', options: { colorize: true, translateTime: 'HH:MM:ss' } } }
        : {}),
    });
  }

  public static create(dependencies: Dependencies): PinoLogger {
    return new PinoLogger(dependencies);
  }

  public info(message: string, context?: LogContext): void {
    this.#logger.info(context ?? {}, message);
  }

  public warn(message: string, context?: LogContext): void {
    this.#logger.warn(context ?? {}, message);
  }

  public error(message: string, context?: LogContext): void {
    this.#logger.error(context ?? {}, message);
  }

  public debug(message: string, context?: LogContext): void {
    this.#logger.debug(context ?? {}, message);
  }
}
