"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { pageTransition } from "@/lib/motion";
import { useAuth } from "@/lib/auth-context";
import { useToast } from "@/lib/toast-context";
import * as api from "@/lib/api";
import { ApiError } from "@/lib/api";
import type { Item } from "@/lib/types";
import { Button } from "@/components/ui/Button";
import { Card, CardBody } from "@/components/ui/Card";
import { Input, Select, Textarea } from "@/components/ui/Input";
import { Badge } from "@/components/ui/Badge";

type Step = "details" | "photo" | "inspection" | "done";

export default function NewItemPage() {
  const { user, token, loading } = useAuth();
  const { push } = useToast();
  const router = useRouter();

  const [step, setStep] = useState<Step>("details");
  const [item, setItem] = useState<Item | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("Cameras");
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [pricePerDay, setPricePerDay] = useState("");
  const [depositAmount, setDepositAmount] = useState("");
  const [location, setLocation] = useState("");

  const [imageFile, setImageFile] = useState<File | null>(null);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [decision, setDecision] = useState<{
    decision: "PASS" | "REVIEW";
    reasons: string[];
  } | null>(null);

  if (!loading && (!user || user.role !== "OWNER")) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <p className="text-muted">Only owner accounts can list items.</p>
      </div>
    );
  }

  async function handleCreateItem(event: React.FormEvent) {
    event.preventDefault();
    if (!token) return;
    setSubmitting(true);

    try {
      const { item: created } = await api.createItem(
        {
          title,
          description,
          category,
          brand: brand || undefined,
          model: model || undefined,
          pricePerDay: Number(pricePerDay),
          depositAmount: Number(depositAmount),
          location: location || undefined,
        },
        token,
      );
      setItem(created);
      setStep("photo");
      push("Item created — add a photo and inspection video next.", "success");
    } catch (err) {
      push(
        err instanceof ApiError ? err.message : "Unable to create item",
        "error",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUploadPhoto() {
    if (!token || !item || !imageFile) return;
    setSubmitting(true);

    try {
      await api.uploadItemImage(item.id, imageFile, token);
      push("Photo uploaded.", "success");
      setStep("inspection");
    } catch (err) {
      push(
        err instanceof ApiError ? err.message : "Unable to upload photo",
        "error",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUploadInspection() {
    if (!token || !item || !videoFile) return;
    setSubmitting(true);

    try {
      const { inspection } = await api.uploadInitialInspection(
        item.id,
        videoFile,
        token,
      );
      const { decision } = await api.analyzeInspection(
        inspection.id,
        token,
      );
      setDecision(decision);
      setStep("done");

      if (decision.decision === "PASS") {
        push("Inspection passed — your item is live!", "success");
      } else {
        push("Inspection needs another look — see notes below.", "info");
      }
    } catch (err) {
      push(
        err instanceof ApiError
          ? err.message
          : "Unable to process inspection",
        "error",
      );
    } finally {
      setSubmitting(false);
    }
  }

  const steps: Step[] = ["details", "photo", "inspection", "done"];

  return (
    <div className="mx-auto w-full max-w-xl px-4 py-10 sm:px-6">
      <div className="mb-8 flex items-center gap-2">
        {steps.map((s, index) => (
          <div key={s} className="flex flex-1 items-center gap-2">
            <div
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                steps.indexOf(step) >= index
                  ? "bg-accent text-accent-foreground"
                  : "bg-surface-muted text-muted"
              }`}
            >
              {index + 1}
            </div>
            {index < steps.length - 1 ? (
              <div
                className={`h-0.5 flex-1 rounded ${
                  steps.indexOf(step) > index ? "bg-accent" : "bg-border"
                }`}
              />
            ) : null}
          </div>
        ))}
      </div>

      <AnimatePresence mode="wait">
      {step === "details" ? (
        <motion.div key="details" initial="hidden" animate="show" exit="exit" variants={pageTransition}>
        <Card>
          <CardBody>
            <h1 className="text-xl font-semibold">List a new item</h1>
            <p className="mt-1 text-sm text-muted">
              Tell renters what you're offering.
            </p>
            <form
              onSubmit={handleCreateItem}
              className="mt-6 flex flex-col gap-4"
            >
              <Input
                label="Title"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Sony A7 IV Mirrorless Camera"
              />
              <Textarea
                label="Description"
                required
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Condition, what's included, anything renters should know…"
              />
              <div className="grid grid-cols-2 gap-3">
                <Select
                  label="Category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  {[
                    "Cameras",
                    "Audio",
                    "Power Tools",
                    "Outdoor",
                    "Party & Events",
                    "Electronics",
                    "Other",
                  ].map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </Select>
                <Input
                  label="Location"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Austin, TX"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="Brand"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                />
                <Input
                  label="Model"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="Price per day (INR)"
                  type="number"
                  min={1}
                  step="0.01"
                  required
                  value={pricePerDay}
                  onChange={(e) => setPricePerDay(e.target.value)}
                />
                <Input
                  label="Deposit amount (INR)"
                  type="number"
                  min={1}
                  step="0.01"
                  required
                  value={depositAmount}
                  onChange={(e) => setDepositAmount(e.target.value)}
                />
              </div>
              <Button type="submit" size="lg" loading={submitting}>
                Continue
              </Button>
            </form>
          </CardBody>
        </Card>
        </motion.div>
      ) : null}

      {step === "photo" ? (
        <motion.div key="photo" initial="hidden" animate="show" exit="exit" variants={pageTransition}>
        <Card>
          <CardBody>
            <h1 className="text-xl font-semibold">Add a photo</h1>
            <p className="mt-1 text-sm text-muted">
              A clear photo helps renters trust your listing.
            </p>
            <div className="mt-6 flex flex-col gap-4">
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setImageFile(e.target.files?.[0] ?? null)}
                className="text-sm"
              />
              <Button
                onClick={handleUploadPhoto}
                size="lg"
                loading={submitting}
                disabled={!imageFile}
              >
                Upload photo
              </Button>
              <button
                onClick={() => setStep("inspection")}
                className="text-sm text-muted underline underline-offset-2"
              >
                Skip for now
              </button>
            </div>
          </CardBody>
        </Card>
        </motion.div>
      ) : null}

      {step === "inspection" ? (
        <motion.div key="inspection" initial="hidden" animate="show" exit="exit" variants={pageTransition}>
        <Card>
          <CardBody>
            <h1 className="text-xl font-semibold">
              Initial condition inspection
            </h1>
            <p className="mt-1 text-sm text-muted">
              Upload a short video of the item's current condition. Our AI
              reviews it before the listing goes live — this creates the
              baseline we compare against at return.
            </p>
            <div className="mt-6 flex flex-col gap-4">
              <input
                type="file"
                accept="video/mp4,video/quicktime,video/webm"
                onChange={(e) => setVideoFile(e.target.files?.[0] ?? null)}
                className="text-sm"
              />
              <Button
                onClick={handleUploadInspection}
                size="lg"
                loading={submitting}
                disabled={!videoFile}
              >
                Upload &amp; analyze
              </Button>
            </div>
          </CardBody>
        </Card>
        </motion.div>
      ) : null}

      {step === "done" ? (
        <motion.div key="done" initial="hidden" animate="show" exit="exit" variants={pageTransition}>
        <Card>
          <CardBody className="text-center">
            <Badge tone={decision?.decision === "PASS" ? "success" : "warning"}>
              {decision?.decision === "PASS"
                ? "Listing is live"
                : "Needs another look"}
            </Badge>
            <h1 className="mt-4 text-xl font-semibold">
              {decision?.decision === "PASS"
                ? "You're all set!"
                : "Almost there"}
            </h1>
            {decision?.decision === "REVIEW" && decision.reasons.length ? (
              <ul className="mx-auto mt-4 max-w-sm list-disc space-y-1 pl-5 text-left text-sm text-muted">
                {decision.reasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-muted">
                Renters can now discover and request this item.
              </p>
            )}
            <div className="mt-6 flex justify-center gap-3">
              <Button
                variant="outline"
                onClick={() => router.push(`/items/${item?.id}`)}
              >
                View listing
              </Button>
              <Button onClick={() => router.push("/dashboard")}>
                Go to dashboard
              </Button>
            </div>
          </CardBody>
        </Card>
        </motion.div>
      ) : null}
      </AnimatePresence>
    </div>
  );
}
