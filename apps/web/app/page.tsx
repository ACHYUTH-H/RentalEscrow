"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import * as api from "@/lib/api";
import type { Item } from "@/lib/types";
import { ItemCard } from "@/components/ItemCard";
import { PageSpinner } from "@/components/ui/Spinner";
import { EmptyState } from "@/components/ui/EmptyState";
import { Reveal } from "@/components/Reveal";
import { RotatingBadge } from "@/components/RotatingBadge";
import { fadeInUp, staggerContainer, staggerItem } from "@/lib/motion";

const CATEGORY_ALL = "All";

const TRUST_PANEL = [
  { id: "001", label: "Payment held in escrow until pickup is confirmed" },
  { id: "002", label: "Owner logs a video condition check before listing" },
  { id: "003", label: "Renter logs pickup + return, timestamped" },
  { id: "004", label: "AI compares before/after for real damage claims" },
  { id: "005", label: "Payouts release only once a webhook confirms it" },
];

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
    <div className="flex w-full flex-col">
      <section className="bg-dot-grid relative w-full overflow-hidden bg-ink-bg text-ink-foreground">
        <div className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-10 px-4 py-16 sm:px-6 sm:py-24 lg:grid-cols-5 lg:items-center">
          <motion.div
            initial="hidden"
            animate="show"
            variants={fadeInUp}
            className="flex flex-col gap-5 lg:col-span-3"
          >
            <span className="flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-accent">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" />
              Escrow-protected rentals
            </span>
            <h1 className="max-w-xl text-4xl font-semibold leading-[1.05] tracking-tight sm:text-5xl">
              Every rental, already protected. So you just show up.
            </h1>
            <p className="max-w-md text-sm text-ink-muted sm:text-base">
              Payment held in escrow, a logged pickup and return
              inspection, and an AI-assisted damage claim process if
              anything goes wrong — built in, not bolted on.
            </p>
            <div className="mt-2 flex items-center gap-2 rounded-lg border border-ink-border bg-ink-surface px-4 py-3 font-mono text-sm">
              <span className="text-accent">$</span>
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="search cameras, tools, gear…"
                className="w-full bg-transparent text-ink-foreground placeholder:text-ink-muted focus:outline-none"
              />
            </div>
          </motion.div>

          <motion.div
            initial="hidden"
            animate="show"
            variants={fadeInUp}
            transition={{ delay: 0.1 }}
            className="panel-dark relative lg:col-span-2"
          >
            <div className="panel-dark-header">
              <span className="panel-dark-dot" />
              <span className="panel-dark-dot" />
              <span className="panel-dark-dot" />
              <span className="ml-2 font-mono text-[11px] uppercase tracking-widest text-ink-muted">
                Why it&apos;s safe
              </span>
            </div>
            <ul className="flex flex-col gap-3 px-4 py-4 font-mono text-xs">
              {TRUST_PANEL.map((row) => (
                <li key={row.id} className="flex gap-3 text-ink-muted">
                  <span className="text-ink-muted/60">{row.id}</span>
                  <span className="text-ink-foreground">{row.label}</span>
                </li>
              ))}
            </ul>
            <div className="hidden sm:block">
              <RotatingBadge
                text="ESCROW HELD · AI VERIFIED · ESCROW HELD · AI VERIFIED · "
                size={104}
                className="absolute -bottom-6 -right-6 text-ink-muted/70"
              />
            </div>
          </motion.div>
        </div>
      </section>

      <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
        <Reveal className="mb-6 flex flex-wrap gap-2">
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
        </Reveal>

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
              whileInView="show"
              viewport={{ once: true, amount: 0.1 }}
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
    </div>
  );
}
