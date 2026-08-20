import { DomainError } from '../../domain/errors/DomainError';
import { HandlerNotRegisteredError } from './HandlerNotRegisteredError';
import { IEither, Left } from '../../domain/Either';
import { IQueryBus } from './IQueryBus';
import { IQueryHandler } from '../contracts/IQueryHandler';

type AnyQueryHandler = IQueryHandler<unknown, unknown>;

export class QueryBus implements IQueryBus {
  readonly #handlers = new Map<string, AnyQueryHandler>();

  private constructor() {}

  public static create(): QueryBus {
    return new QueryBus();
  }

  public register<TQuery, TResult>(queryName: string, handler: IQueryHandler<TQuery, TResult>): void {
    this.#handlers.set(queryName, handler as AnyQueryHandler);
  }

  public async execute<TQuery, TResult>(
    queryName: string,
    query: TQuery,
  ): Promise<IEither<DomainError, TResult>> {
    const handler = this.#handlers.get(queryName);

    if (handler === undefined) {
      return Left.create(HandlerNotRegisteredError.create({ handlerName: queryName, bus: 'query' }));
    }

    return (await handler.execute(query)) as IEither<DomainError, TResult>;
  }
}
