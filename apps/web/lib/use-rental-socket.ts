"use client";

import { useEffect } from "react";
import { io, type Socket } from "socket.io-client";
import { API_URL } from "./api";

let sharedSocket: Socket | null = null;

function getSocket(token: string) {
  if (!sharedSocket) {
    sharedSocket = io(API_URL, {
      auth: { token },
      transports: ["websocket", "polling"],
    });
  }

  return sharedSocket;
}

/**
 * Joins a rental's realtime room and invokes onEvent for every
 * rental:status / rental:damage-claim broadcast while mounted. See
 * services/api/src/lib/realtime.ts for the server side.
 */
export function useRentalSocket(
  rentalId: string | undefined,
  token: string | null,
  onEvent: () => void,
) {
  useEffect(() => {
    if (!rentalId || !token) {
      return;
    }

    const socket = getSocket(token);

    socket.emit("join-rental", rentalId);

    socket.on("rental:status", onEvent);
    socket.on("rental:damage-claim", onEvent);

    return () => {
      socket.off("rental:status", onEvent);
      socket.off("rental:damage-claim", onEvent);
      socket.emit("leave-rental", rentalId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rentalId, token]);
}
