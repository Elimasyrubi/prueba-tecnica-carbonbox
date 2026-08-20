import { ActivityData } from '../../../src/document-processing/domain/entities/ActivityData';

const validInput = {
  id: 'activity-1',
  uploadId: 'upload-1',
  rowNumber: 2,
  category: 'Electricity',
  amount: '150.5',
  unit: 'kWh',
  date: '2024-01-15',
};

describe('ActivityData', () => {
  it('construye una fila valida y expone primitivas normalizadas', () => {
    const result = ActivityData.create(validInput);

    expect(result.isRight()).toBe(true);
    if (result.isRight()) {
      const primitives = result.value.toPrimitives();
      expect(primitives.category).toBe('Electricity');
      expect(primitives.amount).toBe(150.5);
      expect(primitives.date.toISOString()).toBe('2024-01-15T00:00:00.000Z');
      expect(primitives.rowNumber).toBe(2);
    }
  });

  it('reporta el campo exacto que fallo, en orden category -> amount -> unit -> date', () => {
    const cases: { input: Record<string, unknown>; field: string }[] = [
      { input: { category: '' }, field: 'category' },
      { input: { amount: '-1' }, field: 'amount' },
      { input: { unit: '  ' }, field: 'unit' },
      { input: { date: '15/01/2024' }, field: 'date' },
    ];

    for (const testCase of cases) {
      const result = ActivityData.create({ ...validInput, ...testCase.input });

      expect(result.isLeft()).toBe(true);
      if (result.isLeft()) {
        expect(result.value.getField()).toBe(testCase.field);
      }
    }
  });

  it('cortocircuita en el primer campo invalido', () => {
    const result = ActivityData.create({ ...validInput, category: '', amount: '-5' });

    expect(result.isLeft()).toBe(true);
    if (result.isLeft()) {
      expect(result.value.getField()).toBe('category');
    }
  });

  it('rechaza numeros en notacion no decimal que Number() aceptaria', () => {
    for (const amount of ['0x10', '0b101', '0o17', 'Infinity']) {
      const result = ActivityData.create({ ...validInput, amount });
      expect(result.isLeft()).toBe(true);
    }
  });

  it('rehidrata desde primitivas sin revalidar', () => {
    const created = ActivityData.create(validInput);
    if (created.isLeft()) {
      throw new Error('fixture invalido');
    }

    const rehydrated = ActivityData.fromPrimitives(created.value.toPrimitives());

    expect(rehydrated.toPrimitives()).toEqual(created.value.toPrimitives());
  });
});
