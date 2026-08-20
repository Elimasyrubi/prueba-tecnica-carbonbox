import { DomainError } from '../../domain/errors/DomainError';
import { IEither } from '../../domain/Either';

/** Contrato de todo command handler: escribe y devuelve Either (Art. 3). */
export interface ICommandHandler<TCommand, TResult> {
  execute(command: TCommand): Promise<IEither<DomainError, TResult>>;
}
