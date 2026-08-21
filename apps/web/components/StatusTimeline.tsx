"use client";

import { motion } from "framer-motion";
import type { RentalStatusHistoryEntry } from "@/lib/types";
import { RENTAL_STATUS_LABEL, formatDateTime } from "@/lib/utils";

export function StatusTimeline({
  entries,
}: {
  entries: RentalStatusHistoryEntry[];
}) {
  return (
    <ol className="flex flex-col gap-0">
      {entries.map((entry, index) => (
        <motion.li
          key={entry.id}
          initial={{ opacity: 0, x: -8 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: index * 0.05 }}
          className="relative flex gap-3 pb-6 last:pb-0"
        >
          {index < entries.length - 1 ? (
            <span className="absolute left-[5px] top-3 h-full w-px bg-border" />
          ) : null}
          <span
            className={`relative z-10 mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${
              index === entries.length - 1
                ? "bg-accent"
                : "bg-border"
            }`}
          />
          <div>
            <p className="text-sm font-medium text-foreground">
              {RENTAL_STATUS_LABEL[entry.status]}
            </p>
            {entry.note ? (
              <p className="text-xs text-muted">{entry.note}</p>
            ) : null}
            <p className="text-xs text-muted">
              {formatDateTime(entry.createdAt)}
            </p>
          </div>
        </motion.li>
      ))}
    </ol>
  );
}
