export type LogContext = Record<string, unknown>;

/** Puerto de logging. La implementacion concreta (pino) vive en infrastructure. */
export interface ILogger {
  info(message: string, context?: LogContext): void;
  warn(message: string, context?: LogContext): void;
  error(message: string, context?: LogContext): void;
  debug(message: string, context?: LogContext): void;
}
