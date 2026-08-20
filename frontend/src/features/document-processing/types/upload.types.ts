/** Espejo del contrato del backend (spec seccion 4). */

export type UploadStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';

export type ValidationErrorDetail = {
  rowNumber: number;
  field: string;
  reason: string;
};

export type Upload = {
  id: string;
  fileName: string;
  status: UploadStatus;
  userId: string;
  totalRows: number | null;
  processedRows: number | null;
  failedRows: number | null;
  errorMessage: string | null;
  validationErrors: ValidationErrorDetail[] | null;
  createdAt: string;
  updatedAt: string;
};

export type CreatedUpload = {
  id: string;
  fileName: string;
  status: UploadStatus;
  createdAt: string;
};

export type ActivityDataRow = {
  id: string;
  rowNumber: number;
  category: string;
  amount: number;
  unit: string;
  date: string;
};

export type UploadStats = {
  total: number;
  pending: number;
  processing: number;
  completed: number;
  failed: number;
};

export type Paginated<T> = {
  data: T[];
  total: number;
  page: number;
  limit: number;
};

export const TERMINAL_STATUSES: readonly UploadStatus[] = ['COMPLETED', 'FAILED'];

export const isTerminalStatus = (status: UploadStatus | undefined): boolean =>
  status !== undefined && TERMINAL_STATUSES.includes(status);
