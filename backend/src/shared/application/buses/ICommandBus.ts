import { DomainError } from '../../domain/errors/DomainError';
import { ICommandHandler } from '../contracts/ICommandHandler';
import { IEither } from '../../domain/Either';

/**
 * Bus de comandos minimo: un Map de nombre -> handler.
 * Sin registries ni auto-discovery: con un bounded context no pagan su costo.
 */
export interface ICommandBus {
  register<TCommand, TResult>(commandName: string, handler: ICommandHandler<TCommand, TResult>): void;
  execute<TCommand, TResult>(commandName: string, command: TCommand): Promise<IEither<DomainError, TResult>>;
}
