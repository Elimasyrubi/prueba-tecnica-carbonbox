/**
 * Base de todos los value objects: inmutables, sin identidad,
 * comparados por valor. La validacion vive en el `static create()`
 * de cada subclase y devuelve Either.
 */
export abstract class ValueObject<T> {
  protected readonly props: T;

  protected constructor(props: T) {
    this.props = Object.freeze(props);
  }

  public equals(other?: ValueObject<T>): boolean {
    if (other === undefined || other === null) {
      return false;
    }
    return JSON.stringify(this.props) === JSON.stringify(other.props);
  }

  public toPrimitives(): T {
    return this.props;
  }
}
