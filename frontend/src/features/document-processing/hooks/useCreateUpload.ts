'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { queryKeys } from '../api/queryKeys';
import { uploadsApi } from '../api/uploadsApi';
import type { CreatedUpload } from '../types/upload.types';

export const useCreateUpload = () => {
  const queryClient = useQueryClient();
  const [progress, setProgress] = useState(0);

  const mutation = useMutation<CreatedUpload, Error, File>({
    mutationFn: (file: File) => uploadsApi.create(file, setProgress),
    onMutate: () => {
      setProgress(0);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.all });
    },
  });

  return { ...mutation, progress };
};
