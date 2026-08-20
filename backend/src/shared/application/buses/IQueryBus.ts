import { DomainError } from '../../domain/errors/DomainError';
import { IEither } from '../../domain/Either';
import { IQueryHandler } from '../contracts/IQueryHandler';

export interface IQueryBus {
  register<TQuery, TResult>(queryName: string, handler: IQueryHandler<TQuery, TResult>): void;
  execute<TQuery, TResult>(queryName: string, query: TQuery): Promise<IEither<DomainError, TResult>>;
}
