import { ProcessFileInput } from '../types/ProcessFileTypes';

export class ProcessFileCommand {
  public static readonly NAME = 'ProcessFileCommand';

  readonly #input: ProcessFileInput;

  private constructor(input: ProcessFileInput) {
    this.#input = input;
  }

  public static create(input: ProcessFileInput): ProcessFileCommand {
    return new ProcessFileCommand(input);
  }

  public getInput(): ProcessFileInput {
    return this.#input;
  }
}
