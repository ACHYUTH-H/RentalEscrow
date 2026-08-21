import { mockDeep, mockReset, type DeepMockProxy } from "jest-mock-extended";
import type { PrismaClient } from "@prisma/client";

export const prismaMock: DeepMockProxy<PrismaClient> =
  mockDeep<PrismaClient>();

// Interactive transactions: run the callback with the same deep mock
// standing in for `tx`, so service code written as
// `prisma.$transaction(async (tx) => { ... })` exercises the exact
// same expectations we set on prismaMock.
prismaMock.$transaction.mockImplementation(((arg: unknown) => {
  if (typeof arg === "function") {
    return (arg as (tx: typeof prismaMock) => unknown)(prismaMock);
  }

  return Promise.all(arg as Promise<unknown>[]);
}) as unknown as PrismaClient["$transaction"]);

export function resetPrismaMock() {
  mockReset(prismaMock);

  prismaMock.$transaction.mockImplementation(((arg: unknown) => {
    if (typeof arg === "function") {
      return (arg as (tx: typeof prismaMock) => unknown)(prismaMock);
    }

    return Promise.all(arg as Promise<unknown>[]);
  }) as unknown as PrismaClient["$transaction"]);
}
