import Link from "next/link";
import { motion } from "framer-motion";
import type { Rental } from "@/lib/types";
import {
  RENTAL_STATUS_LABEL,
  RENTAL_STATUS_TONE,
  formatCurrency,
  formatDate,
} from "@/lib/utils";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";

export function RentalCard({
  rental,
  perspective,
}: {
  rental: Rental;
  perspective: "renter" | "owner";
}) {
  const counterparty =
    perspective === "renter" ? rental.owner : rental.renter;
  const image = rental.item?.images?.[0];

  return (
    <Link href={`/rentals/${rental.id}`}>
      <motion.div whileHover={{ x: 4 }} transition={{ type: "spring", stiffness: 300, damping: 24 }}>
      <Card className="flex items-center gap-4 p-4 transition-shadow hover:card-shadow-lift">
        <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-surface-muted">
          {image?.signedUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={image.signedUrl}
              alt=""
              className="h-full w-full object-cover"
            />
          ) : null}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <h3 className="truncate text-sm font-semibold">
              {rental.item?.title ?? "Item"}
            </h3>
            <Badge tone={RENTAL_STATUS_TONE[rental.status]}>
              {RENTAL_STATUS_LABEL[rental.status]}
            </Badge>
          </div>
          <p className="mt-1 text-xs text-muted">
            {formatDate(rental.startDate)} – {formatDate(rental.endDate)}
            {counterparty ? ` · with ${counterparty.name}` : ""}
          </p>
          {rental.item ? (
            <p className="mt-1 text-xs font-medium text-foreground">
              {formatCurrency(rental.item.pricePerDay)} / day
            </p>
          ) : null}
        </div>
      </Card>
      </motion.div>
    </Link>
  );
}
