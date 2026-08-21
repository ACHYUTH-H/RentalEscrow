import { jest } from "@jest/globals";
import { createServer } from "node:http";
import { type AddressInfo } from "node:net";
import { io as ioClient, type Socket as ClientSocket } from "socket.io-client";
import {
  prismaMock,
  resetPrismaMock,
} from "./mocks/prismaMock.js";

const getUserMock = jest.fn(async () => ({
  data: { user: null as { id: string } | null },
  error: null as Error | null,
}));

jest.unstable_mockModule("../lib/prisma.js", () => ({
  prisma: prismaMock,
}));

jest.unstable_mockModule("../lib/supabase.js", () => ({
  supabaseAdmin: {
    auth: {
      getUser: getUserMock,
    },
  },
}));

const { initRealtime, emitToRental } = await import(
  "../lib/realtime.js"
);

const OWNER_ID = "owner-1";
const RENTER_ID = "renter-1";
const STRANGER_ID = "stranger-1";
const RENTAL_ID = "rental-1";

let httpServer: ReturnType<typeof createServer>;
let port: number;

function connectClient(token: string): Promise<ClientSocket> {
  return new Promise((resolve, reject) => {
    const socket = ioClient(`http://localhost:${port}`, {
      auth: { token },
      transports: ["websocket"],
      reconnection: false,
    });

    socket.on("connect", () => resolve(socket));
    socket.on("connect_error", (error) => reject(error));
  });
}

beforeAll(async () => {
  httpServer = createServer();
  initRealtime(httpServer);

  await new Promise<void>((resolve) => {
    httpServer.listen(0, () => resolve());
  });

  port = (httpServer.address() as AddressInfo).port;
});

afterAll(() => {
  httpServer.close();
});

beforeEach(() => {
  resetPrismaMock();
  getUserMock.mockReset();
});

describe("realtime auth", () => {
  it("rejects a connection with no token", async () => {
    await expect(
      connectClient(""),
    ).rejects.toBeDefined();
  });

  it("rejects a connection whose Supabase token doesn't resolve to a local user", async () => {
    getUserMock.mockResolvedValue({
      data: { user: { id: STRANGER_ID } },
      error: null,
    });
    prismaMock.user.findUnique.mockResolvedValue(null);

    await expect(
      connectClient("stranger-token"),
    ).rejects.toBeDefined();
  });

  it("accepts a connection with a valid token resolving to a local user", async () => {
    getUserMock.mockResolvedValue({
      data: { user: { id: RENTER_ID } },
      error: null,
    });
    prismaMock.user.findUnique.mockResolvedValue({
      id: RENTER_ID,
    } as never);

    const socket = await connectClient("renter-token");
    expect(socket.connected).toBe(true);
    socket.disconnect();
  });
});

describe("join-rental", () => {
  it("only allows a rental participant to join its room", async () => {
    getUserMock.mockResolvedValue({
      data: { user: { id: RENTER_ID } },
      error: null,
    });
    prismaMock.user.findUnique.mockResolvedValue({
      id: RENTER_ID,
    } as never);
    prismaMock.rental.findUnique.mockResolvedValue({
      ownerId: OWNER_ID,
      renterId: RENTER_ID,
    } as never);

    const socket = await connectClient("renter-token");

    const ack = await new Promise<{
      ok: boolean;
      message?: string;
    }>((resolve) => {
      socket.emit("join-rental", RENTAL_ID, resolve);
    });

    expect(ack.ok).toBe(true);
    socket.disconnect();
  });

  it("rejects joining a rental the user isn't part of", async () => {
    getUserMock.mockResolvedValue({
      data: { user: { id: STRANGER_ID } },
      error: null,
    });
    prismaMock.user.findUnique.mockResolvedValue({
      id: STRANGER_ID,
    } as never);
    prismaMock.rental.findUnique.mockResolvedValue({
      ownerId: OWNER_ID,
      renterId: RENTER_ID,
    } as never);

    const socket = await connectClient("stranger-token");

    const ack = await new Promise<{
      ok: boolean;
      message?: string;
    }>((resolve) => {
      socket.emit("join-rental", RENTAL_ID, resolve);
    });

    expect(ack.ok).toBe(false);
    socket.disconnect();
  });

  it("broadcasts emitToRental only to sockets in that rental's room", async () => {
    getUserMock.mockResolvedValue({
      data: { user: { id: RENTER_ID } },
      error: null,
    });
    prismaMock.user.findUnique.mockResolvedValue({
      id: RENTER_ID,
    } as never);
    prismaMock.rental.findUnique.mockResolvedValue({
      ownerId: OWNER_ID,
      renterId: RENTER_ID,
    } as never);

    const socket = await connectClient("renter-token");

    await new Promise<{ ok: boolean }>((resolve) => {
      socket.emit("join-rental", RENTAL_ID, resolve);
    });

    const eventPromise = new Promise((resolve) => {
      socket.once("rental:status", resolve);
    });

    emitToRental(RENTAL_ID, "rental:status", {
      rentalId: RENTAL_ID,
      status: "PICKED_UP",
    });

    const payload = await eventPromise;

    expect(payload).toEqual({
      rentalId: RENTAL_ID,
      status: "PICKED_UP",
    });

    socket.disconnect();
  });
});
