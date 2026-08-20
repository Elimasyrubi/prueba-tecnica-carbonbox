'use client';

import { useQuery } from '@tanstack/react-query';

import { isTerminalStatus } from '../types/upload.types';
import { queryKeys } from '../api/queryKeys';
import { uploadsApi } from '../api/uploadsApi';

export const POLLING_INTERVAL_MS = 3000;

/**
 * Detalle con polling cada 3 s mientras el upload no llego a un estado
 * terminal. Al llegar a COMPLETED o FAILED el intervalo devuelve false y
 * el polling se detiene solo: no queda una peticion cada 3 s para siempre.
 */
export const useUpload = (id: string) =>
  useQuery({
    queryKey: queryKeys.detail(id),
    queryFn: () => uploadsApi.getById(id),
    staleTime: 0,
    refetchInterval: (query) => (isTerminalStatus(query.state.data?.status) ? false : POLLING_INTERVAL_MS),
  });
