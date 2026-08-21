import Link from "next/link";
import { motion } from "framer-motion";
import type { Item } from "@/lib/types";
import { formatCurrency } from "@/lib/utils";
import { Card } from "@/components/ui/Card";

export function ItemCard({ item }: { item: Item }) {
  const image = item.images?.[0];

  return (
    <Link href={`/items/${item.id}`} className="group block">
      <motion.div whileHover={{ y: -4 }} transition={{ type: "spring", stiffness: 300, damping: 22 }}>
      <Card className="overflow-hidden transition-shadow group-hover:card-shadow-lift">
        <div className="aspect-[4/3] w-full overflow-hidden bg-surface-muted">
          {image?.signedUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={image.signedUrl}
              alt={item.title}
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-sm text-muted">
              No photo yet
            </div>
          )}
        </div>
        <div className="flex flex-col gap-1 p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium uppercase tracking-wide text-muted">
              {item.category}
            </span>
            {item.location ? (
              <span className="truncate text-xs text-muted">
                {item.location}
              </span>
            ) : null}
          </div>
          <h3 className="truncate text-base font-semibold text-foreground">
            {item.title}
          </h3>
          <p className="text-sm text-muted">
            <span className="font-semibold text-foreground">
              {formatCurrency(item.pricePerDay)}
            </span>{" "}
            / day
          </p>
        </div>
      </Card>
      </motion.div>
    </Link>
  );
}
