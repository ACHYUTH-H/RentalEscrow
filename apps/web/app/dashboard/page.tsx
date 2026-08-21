"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth } from "@/lib/auth-context";
import * as api from "@/lib/api";
import type { Rental } from "@/lib/types";
import { RentalCard } from "@/components/RentalCard";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageSpinner } from "@/components/ui/Spinner";
import { Button } from "@/components/ui/Button";
import { fadeInUp, staggerContainer, staggerItem } from "@/lib/motion";

export default function DashboardPage() {
  const { user, token, loading } = useAuth();
  const router = useRouter();

  const [rentals, setRentals] = useState<{
    asRenter: Rental[];
    asOwner: Rental[];
  } | null>(null);
  const [tab, setTab] = useState<"renter" | "owner">("renter");

  useEffect(() => {
    if (!loading && !user) {
      router.push("/login");
    }
  }, [loading, user, router]);

  useEffect(() => {
    if (token) {
      api.listRentals(token).then(setRentals);
    }
  }, [token]);

  useEffect(() => {
    if (user?.role === "OWNER") {
      setTab("owner");
    }
  }, [user]);

  if (loading || !user || !rentals) {
    return <PageSpinner />;
  }

  const active = tab === "renter" ? rentals.asRenter : rentals.asOwner;

  return (
    <motion.div
      initial="hidden"
      animate="show"
      variants={fadeInUp}
      className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6"
    >
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Your rentals
          </h1>
          <p className="mt-1 text-sm text-muted">
            Track requests, payments, pickups and returns in one place.
          </p>
        </div>
        {user.role === "OWNER" ? (
          <Link href="/items/new">
            <Button>List an item</Button>
          </Link>
        ) : null}
      </div>

      <div className="mb-6 inline-flex gap-1 rounded-xl bg-surface-muted p-1">
        {(["renter", "owner"] as const).map((option) => (
          <button
            key={option}
            onClick={() => setTab(option)}
            className={`focus-ring rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
              tab === option
                ? "bg-surface text-foreground card-shadow"
                : "text-muted hover:text-foreground"
            }`}
          >
            As {option}
            <span className="ml-1.5 text-xs text-muted">
              (
              {option === "renter"
                ? rentals.asRenter.length
                : rentals.asOwner.length}
              )
            </span>
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait">
        {active.length === 0 ? (
          <EmptyState
            key={`empty-${tab}`}
            title={
              tab === "renter"
                ? "No rentals yet"
                : "No one has rented from you yet"
            }
            description={
              tab === "renter"
                ? "Browse the marketplace to find something to rent."
                : "List an item to start receiving requests."
            }
            action={
              <Link href={tab === "renter" ? "/" : "/items/new"}>
                <Button variant="outline">
                  {tab === "renter" ? "Browse items" : "List an item"}
                </Button>
              </Link>
            }
          />
        ) : (
          <motion.div
            key={tab}
            initial="hidden"
            whileInView="show"
            viewport={{ once: true, amount: 0.1 }}
            exit={{ opacity: 0 }}
            variants={staggerContainer}
            className="flex flex-col gap-3"
          >
            {active.map((rental) => (
              <motion.div key={rental.id} variants={staggerItem}>
                <RentalCard rental={rental} perspective={tab} />
              </motion.div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
