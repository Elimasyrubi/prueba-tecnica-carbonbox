import { apiClient } from '@/shared/lib/api-client';
import type {
  ActivityDataRow,
  CreatedUpload,
  Paginated,
  Upload,
  UploadStats,
} from '../types/upload.types';

type Envelope<T> = { data: T };

export type UploadProgressCallback = (percentage: number) => void;

export const uploadsApi = {
  async create(file: File, onProgress?: UploadProgressCallback): Promise<CreatedUpload> {
    const formData = new FormData();
    formData.append('file', file);

    const response = await apiClient.post<Envelope<CreatedUpload>>('/uploads', formData, {
      onUploadProgress: (event) => {
        if (onProgress !== undefined && event.total !== undefined && event.total > 0) {
          onProgress(Math.round((event.loaded * 100) / event.total));
        }
      },
    });

    return response.data.data;
  },

  async getById(id: string): Promise<Upload> {
    const response = await apiClient.get<Envelope<Upload>>(`/uploads/${id}`);
    return response.data.data;
  },

  async list(page: number, limit: number): Promise<Paginated<Upload>> {
    const response = await apiClient.get<Paginated<Upload>>('/uploads', { params: { page, limit } });
    return response.data;
  },

  async getResults(id: string, page: number, limit: number): Promise<Paginated<ActivityDataRow>> {
    const response = await apiClient.get<Paginated<ActivityDataRow>>(`/uploads/${id}/results`, {
      params: { page, limit },
    });
    return response.data;
  },

  async getStats(): Promise<UploadStats> {
    const response = await apiClient.get<Envelope<UploadStats>>('/uploads/stats');
    return response.data.data;
  },
};
