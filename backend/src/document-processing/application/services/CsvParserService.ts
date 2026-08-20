import { parse } from 'csv-parse';
import { Readable } from 'stream';

import { ActivityData } from '../../domain/entities/ActivityData';
import { ValidationErrorDetail } from '../../domain/entities/Upload';
import {
  CsvChunk,
  CsvChunkHandler,
  CsvParseOutcome,
  ICsvParserService,
  ParsedRow,
} from './contracts/ICsvParserService';

type Dependencies = {
  readonly maxRows: number;
  readonly chunkSize: number;
  readonly maxErrorsStored: number;
};

const EXPECTED_HEADER = ['category', 'amount', 'unit', 'date'] as const;

type RawRecord = Record<string, string>;

/**
 * Clase pura: recibe un stream y devuelve el resultado del parseo.
 * No conoce la base de datos ni el storage, asi que se testea sin infraestructura.
 */
export class CsvParserService implements ICsvParserService {
  readonly #dependencies: Dependencies;

  private constructor(dependencies: Dependencies) {
    this.#dependencies = dependencies;
  }

  public static create(dependencies: Dependencies): CsvParserService {
    return new CsvParserService(dependencies);
  }

  /**
   * Pasada previa y barata: solo cuenta filas. Cuesta una lectura extra del
   * archivo (tope 5 MB) a cambio de que la UI tenga barra de progreso real.
   */
  public async countRows(stream: Readable): Promise<number> {
    const parser = stream.pipe(
      parse({
        columns: (header: string[]) => this.#validateHeader(header),
        skip_empty_lines: true,
        trim: true,
        relax_column_count: true,
      }),
    );

    let rows = 0;

    for await (const _record of parser as AsyncIterable<RawRecord>) {
      rows += 1;

      if (rows >= this.#dependencies.maxRows) {
        break;
      }
    }

    return rows;
  }

  public async parse(stream: Readable, onChunk: CsvChunkHandler): Promise<CsvParseOutcome> {
    const parser = stream.pipe(
      parse({
        columns: (header: string[]) => this.#validateHeader(header),
        skip_empty_lines: true,
        trim: true,
        relax_column_count: true,
      }),
    );

    let totalRows = 0;
    let validRows = 0;
    let failedRows = 0;
    let truncated = false;

    const errors: ValidationErrorDetail[] = [];
    let buffer: ParsedRow[] = [];
    let bufferErrors: ValidationErrorDetail[] = [];

    const flush = async (): Promise<void> => {
      if (buffer.length === 0 && bufferErrors.length === 0) {
        return;
      }

      const chunk: CsvChunk = { validRows: buffer, errors: bufferErrors };
      buffer = [];
      bufferErrors = [];
      await onChunk(chunk);
    };

    for await (const record of parser as AsyncIterable<RawRecord>) {
      if (totalRows >= this.#dependencies.maxRows) {
        truncated = true;
        break;
      }

      // +2: la fila 1 es la cabecera y el conteo humano empieza en 1.
      const rowNumber = totalRows + 2;
      totalRows += 1;

      const row: ParsedRow = {
        rowNumber,
        category: record['category'] ?? '',
        amount: record['amount'] ?? '',
        unit: record['unit'] ?? '',
        date: record['date'] ?? '',
      };

      const validation = this.#validateRow(row);

      if (validation === null) {
        validRows += 1;
        buffer.push(row);
      } else {
        failedRows += 1;
        bufferErrors.push(validation);

        if (errors.length < this.#dependencies.maxErrorsStored) {
          errors.push(validation);
        }
      }

      if (buffer.length >= this.#dependencies.chunkSize) {
        await flush();
      }
    }

    await flush();

    return { totalRows, validRows, failedRows, errors, truncated };
  }

  /**
   * La validacion de cada fila la hace el propio dominio: se construye la
   * entidad y su Left indica que campo fallo. Sin reglas duplicadas aqui.
   */
  #validateRow(row: ParsedRow): ValidationErrorDetail | null {
    const result = ActivityData.create({
      id: 'validation-probe',
      uploadId: 'validation-probe',
      rowNumber: row.rowNumber,
      category: row.category,
      amount: row.amount,
      unit: row.unit,
      date: row.date,
    });

    if (result.isRight()) {
      return null;
    }

    return {
      rowNumber: row.rowNumber,
      field: result.value.getField(),
      reason: result.value.message,
    };
  }

  #validateHeader(header: string[]): string[] {
    const normalized = header.map((column) => column.trim().toLowerCase());
    const missing = EXPECTED_HEADER.filter((column) => !normalized.includes(column));

    if (missing.length > 0) {
      throw new Error(
        `La cabecera del CSV debe ser "${EXPECTED_HEADER.join(',')}". Faltan columnas: ${missing.join(', ')}`,
      );
    }

    return normalized;
  }
}
