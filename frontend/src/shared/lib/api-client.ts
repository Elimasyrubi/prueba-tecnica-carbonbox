import axios, { AxiosError } from 'axios';

const baseURL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000/api/v1';

export type ApiErrorBody = {
  error: {
    code: string;
    message: string;
    context?: Record<string, unknown>;
  };
};

/** Error normalizado: el codigo del backend viaja hasta la UI. */
export class ApiError extends Error {
  public readonly code: string;

  public readonly status: number;

  public constructor(code: string, message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
  }
}

export const apiClient = axios.create({
  baseURL,
  headers: { Accept: 'application/json' },
  timeout: 30000,
});

apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError<ApiErrorBody>) => {
    const body = error.response?.data;

    if (body?.error !== undefined) {
      return Promise.reject(new ApiError(body.error.code, body.error.message, error.response?.status ?? 500));
    }

    if (error.code === 'ECONNABORTED') {
      return Promise.reject(new ApiError('TIMEOUT', 'La peticion tardo demasiado', 408));
    }

    return Promise.reject(
      new ApiError('NETWORK_ERROR', 'No se pudo conectar con el servidor. Verifica que la API este corriendo.', 0),
    );
  },
);
