import { Server as SocketIOServer } from "socket.io";
import type { Server as HttpServer } from "node:http";
import { supabaseAdmin } from "./supabase.js";
import { prisma } from "./prisma.js";

let io: SocketIOServer | undefined;

function rentalRoom(rentalId: string) {
  return `rental:${rentalId}`;
}

/**
 * Wires a Socket.IO server onto the same HTTP server Express listens
 * on. Clients authenticate on connect with their Supabase access
 * token (same trust boundary as the REST API's requireAuth
 * middleware — a Supabase JWT resolved to a local User row) and then
 * explicitly join a room per rental via "join-rental", which is only
 * granted to that rental's owner or renter. Broadcasts are scoped to
 * that room so a renter/owner only ever receives events for rentals
 * they're actually part of.
 */
export function initRealtime(httpServer: HttpServer) {
  io = new SocketIOServer(httpServer, {
    cors: {
      origin:
        process.env.FRONTEND_URL ||
        "http://localhost:3000",
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token as
        | string
        | undefined;

      if (!token) {
        return next(
          new Error("Authentication required"),
        );
      }

      const {
        data: { user },
        error,
      } = await supabaseAdmin.auth.getUser(token);

      if (error || !user) {
        return next(
          new Error(
            "Invalid or expired authentication token",
          ),
        );
      }

      const applicationUser =
        await prisma.user.findUnique({
          where: {
            id: user.id,
          },
          select: {
            id: true,
          },
        });

      if (!applicationUser) {
        return next(
          new Error("User profile not found"),
        );
      }

      socket.data.userId = applicationUser.id;

      next();
    } catch (error) {
      next(
        error instanceof Error
          ? error
          : new Error("Authentication failed"),
      );
    }
  });

  io.on("connection", (socket) => {
    socket.on(
      "join-rental",
      async (
        rentalId: unknown,
        ack?: (result: {
          ok: boolean;
          message?: string;
        }) => void,
      ) => {
        try {
          if (typeof rentalId !== "string") {
            throw new Error("Invalid rental ID");
          }

          const userId = socket.data.userId as string;

          const rental = await prisma.rental.findUnique({
            where: {
              id: rentalId,
            },
            select: {
              ownerId: true,
              renterId: true,
            },
          });

          if (
            !rental ||
            (rental.ownerId !== userId &&
              rental.renterId !== userId)
          ) {
            throw new Error(
              "Not a participant in this rental",
            );
          }

          await socket.join(rentalRoom(rentalId));

          ack?.({ ok: true });
        } catch (error) {
          ack?.({
            ok: false,
            message:
              error instanceof Error
                ? error.message
                : "Unable to join rental room",
          });
        }
      },
    );

    socket.on("leave-rental", (rentalId: unknown) => {
      if (typeof rentalId === "string") {
        void socket.leave(rentalRoom(rentalId));
      }
    });
  });

  return io;
}

/**
 * Broadcasts a rental-scoped event. A no-op if realtime hasn't been
 * initialized (e.g. in tests, or if a caller runs outside the HTTP
 * server process) — callers should treat this as fire-and-forget,
 * never something a request's success depends on.
 */
export function emitToRental(
  rentalId: string,
  event: string,
  payload: unknown,
) {
  if (!io) {
    return;
  }

  io.to(rentalRoom(rentalId)).emit(event, payload);
}
