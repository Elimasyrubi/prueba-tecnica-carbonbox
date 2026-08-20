import { PrismaClient } from '@prisma/client';

type Dependencies = {
  readonly databaseUrl: string;
};

/**
 * Unico lugar donde se instancia PrismaClient. Recibe la URL por inyeccion
 * en vez de dejar que Prisma lea process.env por su cuenta (Art. 8).
 */
export class PrismaClientFactory {
  readonly #client: PrismaClient;

  private constructor(dependencies: Dependencies) {
    this.#client = new PrismaClient({
      datasources: { db: { url: dependencies.databaseUrl } },
    });
  }

  public static create(dependencies: Dependencies): PrismaClientFactory {
    return new PrismaClientFactory(dependencies);
  }

  public getClient(): PrismaClient {
    return this.#client;
  }

  public async disconnect(): Promise<void> {
    await this.#client.$disconnect();
  }
}
