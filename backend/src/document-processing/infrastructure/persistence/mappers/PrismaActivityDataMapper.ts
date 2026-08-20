import { ActivityData as PrismaActivityData, Prisma } from '@prisma/client';

import { ActivityData } from '../../../domain/entities/ActivityData';

export class PrismaActivityDataMapper {
  private constructor() {}

  public static create(): PrismaActivityDataMapper {
    return new PrismaActivityDataMapper();
  }

  public toDomain(model: PrismaActivityData): ActivityData {
    return ActivityData.fromPrimitives({
      id: model.id,
      uploadId: model.uploadId,
      rowNumber: model.rowNumber,
      category: model.category,
      amount: model.amount,
      unit: model.unit,
      date: model.date,
    });
  }

  public toPersistence(activityData: ActivityData): Prisma.ActivityDataUncheckedCreateInput {
    const primitives = activityData.toPrimitives();

    return {
      id: primitives.id,
      uploadId: primitives.uploadId,
      rowNumber: primitives.rowNumber,
      category: primitives.category,
      amount: primitives.amount,
      unit: primitives.unit,
      date: primitives.date,
    };
  }
}
