export type HttpSuccessBody<T> = {
  readonly data: T;
};

export type HttpErrorBody = {
  readonly error: {
    readonly code: string;
    readonly message: string;
    readonly context?: Record<string, unknown>;
  };
};

/**
 * Las listas paginadas NO van envueltas en { data: ... }: el contrato del
 * enunciado es { data: [...], total, page, limit } al mismo nivel.
 */
export type HttpPaginatedBody<T> = {
  readonly data: readonly T[];
  readonly total: number;
  readonly page: number;
  readonly limit: number;
};

export type IHttpResponse<T> = {
  readonly statusCode: number;
  readonly body: HttpSuccessBody<T> | HttpPaginatedBody<unknown> | HttpErrorBody;
};
