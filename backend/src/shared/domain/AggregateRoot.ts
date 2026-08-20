/**
 * Base de los aggregate roots. Mantiene la identidad y es el unico
 * punto de entrada a las invariantes del agregado.
 */
export abstract class AggregateRoot<TPrimitives> {
  protected readonly id: string;

  protected constructor(id: string) {
    this.id = id;
  }

  public getId(): string {
    return this.id;
  }

  public abstract toPrimitives(): TPrimitives;
}
