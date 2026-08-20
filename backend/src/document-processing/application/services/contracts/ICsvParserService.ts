import { Readable } from 'stream';

import { ValidationErrorDetail } from '../../../domain/entities/Upload';

export type ParsedRow = {
  readonly rowNumber: number;
  readonly category: string;
  readonly amount: string;
  readonly unit: string;
  readonly date: string;
};

export type CsvChunk = {
  readonly validRows: readonly ParsedRow[];
  readonly errors: readonly ValidationErrorDetail[];
};

export type CsvParseOutcome = {
  readonly totalRows: number;
  readonly validRows: number;
  readonly failedRows: number;
  readonly errors: readonly ValidationErrorDetail[];
  readonly truncated: boolean;
};

export type CsvChunkHandler = (chunk: CsvChunk) => Promise<void>;

/**
 * Puerto de parseo. Recorre el CSV en streaming y entrega lotes ya
 * clasificados; nunca carga el archivo entero en memoria.
 */
export interface ICsvParserService {
  /**
   * Cuenta las filas de datos sin construir entidades. Se usa para conocer el
   * denominador del progreso antes de empezar a procesar.
   */
  countRows(stream: Readable): Promise<number>;
  parse(stream: Readable, onChunk: CsvChunkHandler): Promise<CsvParseOutcome>;
}
