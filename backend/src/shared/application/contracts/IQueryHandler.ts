import { DomainError } from '../../domain/errors/DomainError';
import { IEither } from '../../domain/Either';

/** Contrato de todo query handler: lee y devuelve Either (Art. 3). */
export interface IQueryHandler<TQuery, TResult> {
  execute(query: TQuery): Promise<IEither<DomainError, TResult>>;
}
