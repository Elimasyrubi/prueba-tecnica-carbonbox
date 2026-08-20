import { Readable } from 'stream';

import { CsvChunk } from '../../../src/document-processing/application/services/contracts/ICsvParserService';
import { CsvParserService } from '../../../src/document-processing/application/services/CsvParserService';

const buildParser = (overrides: Partial<{ maxRows: number; chunkSize: number; maxErrorsStored: number }> = {}) =>
  CsvParserService.create({
    maxRows: overrides.maxRows ?? 10000,
    chunkSize: overrides.chunkSize ?? 500,
    maxErrorsStored: overrides.maxErrorsStored ?? 50,
  });

const streamOf = (content: string): Readable => Readable.from([content]);

const collect = async (parser: CsvParserService, content: string) => {
  const chunks: CsvChunk[] = [];
  const outcome = await parser.parse(streamOf(content), async (chunk) => {
    chunks.push(chunk);
  });

  return { outcome, chunks };
};

const HEADER = 'category,amount,unit,date';

describe('CsvParserService', () => {
  it('parsea un archivo valido y entrega las filas por chunks', async () => {
    const content = [HEADER, 'Electricity,150.5,kWh,2024-01-15', 'Natural Gas,75.2,m3,2024-01-16'].join('\n');

    const { outcome, chunks } = await collect(buildParser(), content);

    expect(outcome.totalRows).toBe(2);
    expect(outcome.validRows).toBe(2);
    expect(outcome.failedRows).toBe(0);
    expect(outcome.errors).toHaveLength(0);
    expect(chunks.flatMap((chunk) => chunk.validRows)).toHaveLength(2);
  });

  it('numera las filas como en el archivo, contando la cabecera', async () => {
    const content = [HEADER, 'Electricity,10,kWh,2024-01-15', 'Water,-5,m3,2024-01-16'].join('\n');

    const { outcome } = await collect(buildParser(), content);

    expect(outcome.errors[0]?.rowNumber).toBe(3);
  });

  it('separa filas validas de invalidas sin abortar el procesamiento', async () => {
    const content = [
      HEADER,
      'Electricity,150.5,kWh,2024-01-15',
      'Electricity,-45.2,kWh,2024-03-01',
      ',120,kWh,2024-03-03',
      'Water,95.3,,2024-03-04',
      'Transportation,abc,km,2024-03-05',
      'Natural Gas,80.5,m3,2024-13-45',
      'Waste,12,kg,2024-02-02',
    ].join('\n');

    const { outcome } = await collect(buildParser(), content);

    expect(outcome.totalRows).toBe(7);
    expect(outcome.validRows).toBe(2);
    expect(outcome.failedRows).toBe(5);
    expect(outcome.errors.map((error) => error.field)).toEqual(['amount', 'category', 'unit', 'amount', 'date']);
  });

  it('rechaza el archivo si falta una columna obligatoria en la cabecera', async () => {
    const content = ['category,amount,unit', 'Electricity,150.5,kWh'].join('\n');

    await expect(collect(buildParser(), content)).rejects.toThrow(/cabecera/i);
  });

  it('acepta la cabecera con mayusculas y espacios', async () => {
    const content = [' Category , Amount , Unit , Date ', 'Electricity,150.5,kWh,2024-01-15'].join('\n');

    const { outcome } = await collect(buildParser(), content);

    expect(outcome.validRows).toBe(1);
  });

  it('devuelve cero filas para un archivo con solo cabecera', async () => {
    const { outcome } = await collect(buildParser(), HEADER);

    expect(outcome.totalRows).toBe(0);
    expect(outcome.validRows).toBe(0);
  });

  it('corta en maxRows y lo reporta como truncado', async () => {
    const rows = Array.from({ length: 10 }, (_unused, index) => `Electricity,1,kWh,2024-01-${String(index + 1).padStart(2, '0')}`);
    const content = [HEADER, ...rows].join('\n');

    const { outcome } = await collect(buildParser({ maxRows: 4 }), content);

    expect(outcome.totalRows).toBe(4);
    expect(outcome.truncated).toBe(true);
  });

  it('acota la cantidad de errores almacenados sin perder el conteo', async () => {
    const rows = Array.from({ length: 8 }, () => 'Electricity,-1,kWh,2024-01-01');
    const content = [HEADER, ...rows].join('\n');

    const { outcome } = await collect(buildParser({ maxErrorsStored: 3 }), content);

    expect(outcome.failedRows).toBe(8);
    expect(outcome.errors).toHaveLength(3);
  });

  it('respeta el tamano de chunk configurado', async () => {
    const rows = Array.from({ length: 5 }, () => 'Electricity,1,kWh,2024-01-01');
    const content = [HEADER, ...rows].join('\n');

    const { chunks } = await collect(buildParser({ chunkSize: 2 }), content);

    expect(chunks.length).toBeGreaterThanOrEqual(3);
    expect(chunks[0]?.validRows).toHaveLength(2);
  });

  it('ignora lineas vacias intercaladas', async () => {
    const content = [HEADER, 'Electricity,150.5,kWh,2024-01-15', '', '   ', 'Water,10,m3,2024-01-16'].join('\n');

    const { outcome } = await collect(buildParser(), content);

    expect(outcome.totalRows).toBe(2);
    expect(outcome.validRows).toBe(2);
  });
});

describe('CsvParserService.countRows', () => {
  it('cuenta las filas de datos sin incluir la cabecera', async () => {
    const content = [HEADER, 'Electricity,1,kWh,2024-01-01', 'Water,2,m3,2024-01-02', 'Waste,3,kg,2024-01-03'].join('\n');

    const total = await buildParser().countRows(streamOf(content));

    expect(total).toBe(3);
  });

  it('cuenta tambien las filas invalidas: son parte del total del archivo', async () => {
    const content = [HEADER, 'Electricity,-1,kWh,2024-01-01', 'Water,2,m3,2024-01-02'].join('\n');

    const total = await buildParser().countRows(streamOf(content));

    expect(total).toBe(2);
  });

  it('se detiene en el limite de filas configurado', async () => {
    const rows = Array.from({ length: 20 }, () => 'Electricity,1,kWh,2024-01-01');

    const total = await buildParser({ maxRows: 5 }).countRows(streamOf([HEADER, ...rows].join('\n')));

    expect(total).toBe(5);
  });

  it('devuelve cero para un archivo con solo cabecera', async () => {
    expect(await buildParser().countRows(streamOf(HEADER))).toBe(0);
  });
});
