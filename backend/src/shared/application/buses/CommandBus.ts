import { DomainError } from '../../domain/errors/DomainError';
import { HandlerNotRegisteredError } from './HandlerNotRegisteredError';
import { ICommandBus } from './ICommandBus';
import { ICommandHandler } from '../contracts/ICommandHandler';
import { IEither, Left } from '../../domain/Either';

type AnyCommandHandler = ICommandHandler<unknown, unknown>;

export class CommandBus implements ICommandBus {
  readonly #handlers = new Map<string, AnyCommandHandler>();

  private constructor() {}

  public static create(): CommandBus {
    return new CommandBus();
  }

  public register<TCommand, TResult>(commandName: string, handler: ICommandHandler<TCommand, TResult>): void {
    this.#handlers.set(commandName, handler as AnyCommandHandler);
  }

  public async execute<TCommand, TResult>(
    commandName: string,
    command: TCommand,
  ): Promise<IEither<DomainError, TResult>> {
    const handler = this.#handlers.get(commandName);

    if (handler === undefined) {
      return Left.create(HandlerNotRegisteredError.create({ handlerName: commandName, bus: 'command' }));
    }

    return (await handler.execute(command)) as IEither<DomainError, TResult>;
  }
}
