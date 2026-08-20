/** Claves de cache centralizadas: evita invalidaciones que no coinciden. */
export const queryKeys = {
  all: ['uploads'] as const,
  list: (page: number, limit: number) => [...queryKeys.all, 'list', page, limit] as const,
  detail: (id: string) => [...queryKeys.all, 'detail', id] as const,
  results: (id: string, page: number, limit: number) => [...queryKeys.all, 'results', id, page, limit] as const,
  stats: () => [...queryKeys.all, 'stats'] as const,
};
