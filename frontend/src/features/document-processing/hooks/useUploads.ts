'use client';

import { useQuery } from '@tanstack/react-query';

import { queryKeys } from '../api/queryKeys';
import { uploadsApi } from '../api/uploadsApi';

export const UPLOADS_PAGE_SIZE = 10;

export const useUploads = (page: number, limit: number = UPLOADS_PAGE_SIZE) =>
  useQuery({
    queryKey: queryKeys.list(page, limit),
    queryFn: () => uploadsApi.list(page, limit),
    // La lista tambien refresca sola: hay uploads que cambian de estado en segundo plano.
    refetchInterval: 5000,
  });
