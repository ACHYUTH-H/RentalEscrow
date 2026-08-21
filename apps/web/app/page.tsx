"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import * as api from "@/lib/api";
import type { Item } from "@/lib/types";
import { ItemCard } from "@/components/ItemCard";
import { PageSpinner } from "@/components/ui/Spinner";
import { EmptyState } from "@/components/ui/EmptyState";
import { fadeInUp, staggerContainer, staggerItem } from "@/lib/motion";

const CATEGORY_ALL = "All";

export default function HomePage() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState(CATEGORY_ALL);
  const [query, setQuery] = useState("");

  useEffect(() => {
    api
      .listItems()
      .then(({ items }) => setItems(items))
      .catch(() => setError("Unable to load items right now."));
  }, []);

  if (error) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <EmptyState title="Something went wrong" description={error} />
      </div>
    );
  }

  if (!items) {
    return <PageSpinner />;
  }

  const categories = [
    CATEGORY_ALL,
    ...Array.from(new Set(items.map((item) => item.category))),
  ];

  const filtered = items.filter((item) => {
    const matchesCategory =
      category === CATEGORY_ALL || item.category === category;
    const matchesQuery =
      !query ||
      item.title.toLowerCase().includes(query.toLowerCase()) ||
      item.description.toLowerCase().includes(query.toLowerCase());

    return matchesCategory && matchesQuery;
  });

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
      <motion.section
        initial="hidden"
        animate="show"
        variants={fadeInUp}
        className="mb-10 flex flex-col gap-4 rounded-[calc(var(--radius-card)+0.5rem)] border border-border bg-surface-muted/70 px-6 py-10 sm:px-10"
      >
        <span className="text-xs font-semibold uppercase tracking-widest text-accent">
          Escrow-protected rentals
        </span>
        <h1 className="max-w-xl text-3xl font-semibold tracking-tight sm:text-4xl">
          Rent real gear, with your payment held safe until it's back.
        </h1>
        <p className="max-w-lg text-sm text-muted sm:text-base">
          Every rental is protected end-to-end — escrowed payment, a
          logged pickup and return inspection, and a clear damage-claim
          process if anything goes wrong.
        </p>
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search for cameras, tools, gear…"
          className="focus-ring mt-2 h-12 w-full max-w-md rounded-full border border-border bg-surface px-5 text-sm placeholder:text-muted"
        />
      </motion.section>

      <motion.div
        initial="hidden"
        animate="show"
        variants={fadeInUp}
        className="mb-6 flex flex-wrap gap-2"
      >
        {categories.map((option) => (
          <button
            key={option}
            onClick={() => setCategory(option)}
            className={`focus-ring rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
              category === option
                ? "border-accent bg-accent-soft text-accent"
                : "border-border bg-surface text-muted hover:text-foreground"
            }`}
          >
            {option}
          </button>
        ))}
      </motion.div>

      <AnimatePresence mode="wait">
        {filtered.length === 0 ? (
          <EmptyState
            key="empty"
            title="No items match yet"
            description="Try a different search, or check back soon."
          />
        ) : (
          <motion.div
            key={`${category}-${query}`}
            initial="hidden"
            animate="show"
            variants={staggerContainer}
            className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3"
          >
            {filtered.map((item) => (
              <motion.div key={item.id} variants={staggerItem}>
                <ItemCard item={item} />
              </motion.div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
