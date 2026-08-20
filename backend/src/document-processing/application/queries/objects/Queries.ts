/** Objetos de query inmutables, uno por caso de lectura. */

export class GetUploadByIdQuery {
  public static readonly NAME = 'GetUploadByIdQuery';

  readonly #uploadId: string;

  private constructor(uploadId: string) {
    this.#uploadId = uploadId;
  }

  public static create(uploadId: string): GetUploadByIdQuery {
    return new GetUploadByIdQuery(uploadId);
  }

  public getUploadId(): string {
    return this.#uploadId;
  }
}

export type ListUploadsInput = {
  readonly page: number;
  readonly limit: number;
  readonly userId?: string;
};

export class ListUploadsQuery {
  public static readonly NAME = 'ListUploadsQuery';

  readonly #input: ListUploadsInput;

  private constructor(input: ListUploadsInput) {
    this.#input = input;
  }

  public static create(input: ListUploadsInput): ListUploadsQuery {
    return new ListUploadsQuery(input);
  }

  public getInput(): ListUploadsInput {
    return this.#input;
  }
}

export type GetUploadResultsInput = {
  readonly uploadId: string;
  readonly page: number;
  readonly limit: number;
};

export class GetUploadResultsQuery {
  public static readonly NAME = 'GetUploadResultsQuery';

  readonly #input: GetUploadResultsInput;

  private constructor(input: GetUploadResultsInput) {
    this.#input = input;
  }

  public static create(input: GetUploadResultsInput): GetUploadResultsQuery {
    return new GetUploadResultsQuery(input);
  }

  public getInput(): GetUploadResultsInput {
    return this.#input;
  }
}

export class GetUploadStatsQuery {
  public static readonly NAME = 'GetUploadStatsQuery';

  readonly #userId: string | undefined;

  private constructor(userId?: string) {
    this.#userId = userId;
  }

  public static create(userId?: string): GetUploadStatsQuery {
    return new GetUploadStatsQuery(userId);
  }

  public getUserId(): string | undefined {
    return this.#userId;
  }
}
