"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import * as api from "@/lib/api";
import { ApiError } from "@/lib/api";
import type { Item } from "@/lib/types";
import { useAuth } from "@/lib/auth-context";
import { useToast } from "@/lib/toast-context";
import { daysBetween, formatCurrency } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Card, CardBody } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { PageSpinner } from "@/components/ui/Spinner";
import { Badge } from "@/components/ui/Badge";
import { motion } from "framer-motion";
import { fadeInUp } from "@/lib/motion";
import { Reveal } from "@/components/Reveal";

export default function ItemDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user, token } = useAuth();
  const { push } = useToast();

  const [item, setItem] = useState<Item | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [activeImage, setActiveImage] = useState(0);

  useEffect(() => {
    api
      .getItem(params.id)
      .then(({ item }) => setItem(item))
      .catch(() => setError("This item couldn't be found."));
  }, [params.id]);

  if (error) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <p className="text-muted">{error}</p>
      </div>
    );
  }

  if (!item) {
    return <PageSpinner />;
  }

  const images = item.images ?? [];
  const isOwnItem = user?.id === item.ownerId;
  const nights =
    startDate && endDate ? daysBetween(startDate, endDate) : 0;
  const total = nights * Number(item.pricePerDay);

  async function handleRequest(event: React.FormEvent) {
    event.preventDefault();

    if (!token) {
      router.push("/login");
      return;
    }

    setSubmitting(true);

    try {
      const { rental } = await api.createRental(
        { itemId: item!.id, startDate, endDate },
        token,
      );
      push("Rental request sent to the owner.", "success");
      router.push(`/rentals/${rental.id}`);
    } catch (err) {
      push(
        err instanceof ApiError ? err.message : "Unable to request rental",
        "error",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <motion.div
      initial="hidden"
      animate="show"
      variants={fadeInUp}
      className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6"
    >
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <div className="aspect-[4/3] w-full overflow-hidden rounded-[var(--radius-card)] border border-border bg-surface-muted">
            {images[activeImage]?.signedUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={images[activeImage].signedUrl}
                alt={item.title}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-sm text-muted">
                No photos yet
              </div>
            )}
          </div>
          {images.length > 1 ? (
            <div className="mt-3 flex gap-2">
              {images.map((image, index) => (
                <button
                  key={image.id}
                  onClick={() => setActiveImage(index)}
                  className={`focus-ring h-16 w-16 overflow-hidden rounded-lg border-2 ${
                    activeImage === index
                      ? "border-accent"
                      : "border-transparent"
                  }`}
                >
                  {image.signedUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={image.signedUrl}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                  ) : null}
                </button>
              ))}
            </div>
          ) : null}

          <Reveal className="mt-8">
            <Badge tone="neutral">{item.category}</Badge>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight">
              {item.title}
            </h1>
            {item.location ? (
              <p className="mt-1 text-sm text-muted">{item.location}</p>
            ) : null}
            <p className="mt-5 whitespace-pre-line text-sm leading-relaxed text-foreground/90">
              {item.description}
            </p>
            {(item.brand || item.model) && (
              <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-border pt-6 text-sm">
                {item.brand ? (
                  <div>
                    <dt className="text-muted">Brand</dt>
                    <dd className="font-medium">{item.brand}</dd>
                  </div>
                ) : null}
                {item.model ? (
                  <div>
                    <dt className="text-muted">Model</dt>
                    <dd className="font-medium">{item.model}</dd>
                  </div>
                ) : null}
              </dl>
            )}
          </Reveal>
        </div>

        <div className="lg:col-span-2">
          <Card className="sticky top-24">
            <CardBody>
              <div className="flex items-baseline justify-between">
                <span className="text-2xl font-semibold">
                  {formatCurrency(item.pricePerDay)}
                </span>
                <span className="text-sm text-muted">/ day</span>
              </div>
              <p className="mt-1 text-xs text-muted">
                + {formatCurrency(item.depositAmount)} refundable deposit
              </p>

              {isOwnItem ? (
                <p className="mt-6 rounded-xl bg-surface-muted p-4 text-sm text-muted">
                  This is your own listing.
                </p>
              ) : user && user.role !== "RENTER" ? (
                <p className="mt-6 rounded-xl bg-surface-muted p-4 text-sm text-muted">
                  Only renter accounts can request a rental.
                </p>
              ) : (
                <form
                  onSubmit={handleRequest}
                  className="mt-6 flex flex-col gap-4"
                >
                  <div className="grid grid-cols-2 gap-3">
                    <Input
                      label="Start date"
                      type="date"
                      required
                      min={new Date().toISOString().split("T")[0]}
                      value={startDate}
                      onChange={(event) => setStartDate(event.target.value)}
                    />
                    <Input
                      label="End date"
                      type="date"
                      required
                      min={startDate || undefined}
                      value={endDate}
                      onChange={(event) => setEndDate(event.target.value)}
                    />
                  </div>

                  {nights > 0 ? (
                    <div className="flex items-center justify-between rounded-xl bg-surface-muted px-4 py-3 text-sm">
                      <span className="text-muted">
                        {nights} day{nights === 1 ? "" : "s"}
                      </span>
                      <span className="font-semibold">
                        {formatCurrency(total)}
                      </span>
                    </div>
                  ) : null}

                  <Button
                    type="submit"
                    size="lg"
                    fullWidth
                    loading={submitting}
                    disabled={item.status !== "AVAILABLE"}
                  >
                    {item.status === "AVAILABLE"
                      ? "Request to rent"
                      : "Currently unavailable"}
                  </Button>
                  <p className="text-center text-xs text-muted">
                    The owner needs to accept before payment is collected.
                  </p>
                </form>
              )}
            </CardBody>
          </Card>
        </div>
      </div>
    </motion.div>
  );
}
