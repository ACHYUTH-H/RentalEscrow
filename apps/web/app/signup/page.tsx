"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { useToast } from "@/lib/toast-context";
import { ApiError } from "@/lib/api";
import type { UserRole } from "@/lib/types";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card, CardBody } from "@/components/ui/Card";
import { motion } from "framer-motion";
import { scaleIn } from "@/lib/motion";
import { cn } from "@/lib/utils";

export default function SignupPage() {
  const { signup } = useAuth();
  const { push } = useToast();
  const router = useRouter();

  const [role, setRole] = useState<UserRole>("RENTER");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setLoading(true);

    try {
      await signup({
        name,
        email,
        password,
        phone: phone || undefined,
        role,
      });
      push("Account created — welcome to RentalEscrow!", "success");
      router.push("/dashboard");
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to create account",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-1 items-center justify-center px-4 py-16">
      <motion.div initial="hidden" animate="show" variants={scaleIn} className="w-full max-w-md">
      <Card>
        <CardBody>
          <h1 className="text-2xl font-semibold tracking-tight">
            Create your account
          </h1>
          <p className="mt-1 text-sm text-muted">
            Rent gear, or list your own for others to rent.
          </p>

          <div className="mt-6 grid grid-cols-2 gap-2 rounded-xl bg-surface-muted p-1">
            {(["RENTER", "OWNER"] as const).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setRole(option)}
                className={cn(
                  "focus-ring rounded-lg py-2 text-sm font-medium transition-colors",
                  role === option
                    ? "bg-surface text-foreground card-shadow"
                    : "text-muted hover:text-foreground",
                )}
              >
                {option === "RENTER" ? "I want to rent" : "I want to list items"}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
            <Input
              label="Full name"
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Jamie Rivera"
            />
            <Input
              label="Email"
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
            />
            <Input
              label="Phone (optional)"
              type="tel"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              placeholder="+1 555 000 0000"
            />
            <Input
              label="Password"
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="At least 8 characters"
            />

            {error ? (
              <p className="text-sm text-danger">{error}</p>
            ) : null}

            <Button type="submit" loading={loading} fullWidth size="lg">
              Create account
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-muted">
            Already have an account?{" "}
            <Link href="/login" className="font-medium text-accent">
              Log in
            </Link>
          </p>
        </CardBody>
      </Card>
      </motion.div>
    </div>
  );
}
