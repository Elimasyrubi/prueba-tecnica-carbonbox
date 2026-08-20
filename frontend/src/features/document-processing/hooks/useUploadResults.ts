'use client';

import { useQuery } from '@tanstack/react-query';

import { queryKeys } from '../api/queryKeys';
import { uploadsApi } from '../api/uploadsApi';

export const RESULTS_PAGE_SIZE = 25;

export const useUploadResults = (id: string, page: number, enabled: boolean) =>
  useQuery({
    queryKey: queryKeys.results(id, page, RESULTS_PAGE_SIZE),
    queryFn: () => uploadsApi.getResults(id, page, RESULTS_PAGE_SIZE),
    // Solo se piden los resultados cuando el upload ya termino.
    enabled,
  });
