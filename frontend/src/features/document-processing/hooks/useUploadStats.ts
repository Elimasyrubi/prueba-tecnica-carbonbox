'use client';

import { useQuery } from '@tanstack/react-query';

import { queryKeys } from '../api/queryKeys';
import { uploadsApi } from '../api/uploadsApi';

export const useUploadStats = () =>
  useQuery({
    queryKey: queryKeys.stats(),
    queryFn: () => uploadsApi.getStats(),
    refetchInterval: 5000,
  });
