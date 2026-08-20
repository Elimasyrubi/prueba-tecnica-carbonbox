import { CreateUploadInput } from '../types/CreateUploadTypes';

/** Command inmutable. Se construye siempre con el factory estatico. */
export class CreateUploadCommand {
  public static readonly NAME = 'CreateUploadCommand';

  readonly #input: CreateUploadInput;

  private constructor(input: CreateUploadInput) {
    this.#input = input;
  }

  public static create(input: CreateUploadInput): CreateUploadCommand {
    return new CreateUploadCommand(input);
  }

  public getInput(): CreateUploadInput {
    return this.#input;
  }
}
