import { ActivityDate } from '../../../src/document-processing/domain/value-objects/ActivityDate';
import { Amount } from '../../../src/document-processing/domain/value-objects/Amount';
import { Category } from '../../../src/document-processing/domain/value-objects/Category';
import { FileName } from '../../../src/document-processing/domain/value-objects/FileName';
import { Unit } from '../../../src/document-processing/domain/value-objects/Unit';

describe('FileName', () => {
  it('acepta un csv valido', () => {
    const result = FileName.create('sample-data.csv');

    expect(result.isRight()).toBe(true);
    if (result.isRight()) {
      expect(result.value.getValue()).toBe('sample-data.csv');
    }
  });

  it('rechaza extensiones distintas de .csv', () => {
    expect(FileName.create('datos.xlsx').isLeft()).toBe(true);
    expect(FileName.create('datos').isLeft()).toBe(true);
  });

  it('rechaza nombres vacios', () => {
    expect(FileName.create('   ').isLeft()).toBe(true);
  });

  it('rechaza separadores de ruta para evitar path traversal', () => {
    expect(FileName.create('../../etc/passwd.csv').isLeft()).toBe(true);
    expect(FileName.create('carpeta/archivo.csv').isLeft()).toBe(true);
  });
});

describe('Amount', () => {
  it('acepta numeros positivos en string o number', () => {
    expect(Amount.create('150.5').isRight()).toBe(true);
    expect(Amount.create(200).isRight()).toBe(true);
  });

  it('rechaza cero, negativos y no numericos', () => {
    expect(Amount.create('0').isLeft()).toBe(true);
    expect(Amount.create('-5').isLeft()).toBe(true);
    expect(Amount.create('abc').isLeft()).toBe(true);
    expect(Amount.create('').isLeft()).toBe(true);
  });
});

describe('ActivityDate', () => {
  it('acepta YYYY-MM-DD y normaliza a UTC', () => {
    const result = ActivityDate.create('2024-01-15');

    expect(result.isRight()).toBe(true);
    if (result.isRight()) {
      expect(result.value.toISODateString()).toBe('2024-01-15');
      expect(result.value.getValue().toISOString()).toBe('2024-01-15T00:00:00.000Z');
    }
  });

  it('rechaza otros formatos', () => {
    expect(ActivityDate.create('15/01/2024').isLeft()).toBe(true);
    expect(ActivityDate.create('2024-1-5').isLeft()).toBe(true);
  });

  it('rechaza fechas con formato correcto pero inexistentes', () => {
    expect(ActivityDate.create('2024-02-31').isLeft()).toBe(true);
    expect(ActivityDate.create('2024-13-01').isLeft()).toBe(true);
  });
});

describe('Category y Unit', () => {
  it('aceptan texto no vacio y recortan espacios', () => {
    const category = Category.create('  Electricity  ');
    const unit = Unit.create(' kWh ');

    expect(category.isRight()).toBe(true);
    expect(unit.isRight()).toBe(true);
    if (category.isRight()) {
      expect(category.value.getValue()).toBe('Electricity');
    }
    if (unit.isRight()) {
      expect(unit.value.getValue()).toBe('kWh');
    }
  });

  it('rechazan valores vacios', () => {
    expect(Category.create('').isLeft()).toBe(true);
    expect(Unit.create('   ').isLeft()).toBe(true);
  });
});

describe('Endurecimiento tras la revision de F1', () => {
  it('FileName rechaza traversal codificado y caracteres de control', () => {
    expect(FileName.create('%2e%2e%2fetc%2fpasswd.csv').isLeft()).toBe(true);
    expect(FileName.create('x%00.csv').isLeft()).toBe(true);
    expect(FileName.create('mal\nnombre.csv').isLeft()).toBe(true);
    expect(FileName.create('.csv').isLeft()).toBe(true);
  });

  it('FileName acepta la extension en mayusculas', () => {
    expect(FileName.create('DATOS.CSV').isRight()).toBe(true);
  });

  it('Amount rechaza hexadecimal, binario y octal', () => {
    expect(Amount.create('0x10').isLeft()).toBe(true);
    expect(Amount.create('0b101').isLeft()).toBe(true);
    expect(Amount.create('0o17').isLeft()).toBe(true);
  });

  it('Amount acepta notacion cientifica y decimales sin cero inicial', () => {
    expect(Amount.create('1e5').isRight()).toBe(true);
    expect(Amount.create('.5').isRight()).toBe(true);
  });

  it('ActivityDate devuelve una copia y no se puede mutar desde fuera', () => {
    const result = ActivityDate.create('2024-01-15');
    if (result.isLeft()) {
      throw new Error('fixture invalido');
    }

    result.value.getValue().setUTCFullYear(1900);

    expect(result.value.toISODateString()).toBe('2024-01-15');
  });
});
