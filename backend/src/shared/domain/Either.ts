/**
 * Patron Either para manejo funcional de errores: Left = fallo, Right = exito.
 * Se modela como union discriminada (no interface) para que TypeScript pueda
 * estrechar el tipo tras `isLeft()` / `isRight()` sin casts.
 */
export type IEither<L, R> = Left<L, R> | Right<L, R>;

export class Left<L, R> {
  public readonly value: L;

  private constructor(value: L) {
    this.value = value;
  }

  public static create<L, R>(value: L): Left<L, R> {
    return new Left<L, R>(value);
  }

  public isLeft(): this is Left<L, R> {
    return true;
  }

  public isRight(): this is Right<L, R> {
    return false;
  }
}

export class Right<L, R> {
  public readonly value: R;

  private constructor(value: R) {
    this.value = value;
  }

  public static create<L, R>(value: R): Right<L, R> {
    return new Right<L, R>(value);
  }

  public isLeft(): this is Left<L, R> {
    return false;
  }

  public isRight(): this is Right<L, R> {
    return true;
  }
}
