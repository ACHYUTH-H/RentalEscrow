import express, { type Express } from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";

import authRoutes from "./routes/auth.routes.js";
import itemRoutes from "./routes/item.routes.js";
import inspectionRoutes from "./routes/inspection.routes.js";
import rentalRoutes from "./routes/rental.routes.js";
import paymentRoutes from "./routes/payment.routes.js";
import paymentWebhookRoutes from "./routes/payment-webhook.routes.js";
import damageClaimRoutes from "./routes/damage-claim.routes.js";
import payoutRoutes from "./routes/payout.routes.js";
import aiRoutes from "./routes/ai.routes.js";
import { apiRateLimiter } from "./middlewares/rate-limit.middleware.js";

const app: Express = express();

app.use(helmet());

app.use(
  cors({
    origin:
      process.env.FRONTEND_URL ||
      "http://localhost:3000",
    credentials: true,
  }),
);

/*
 * IMPORTANT:
 * Razorpay webhook must receive the raw request body
 * so its HMAC signature can be verified.
 *
 * This MUST come before express.json().
 */
app.use(
  "/payments/webhook",
  express.raw({
    type: "application/json",
  }),
  paymentWebhookRoutes,
);

/*
 * Normal JSON requests can be parsed after the
 * webhook route has been registered.
 */
app.use(
  express.json({
    limit: "2mb",
  }),
);

app.use(express.urlencoded({ extended: true }));

app.use(morgan("dev"));

/*
 * Webhooks are trusted, HMAC-verified server-to-server traffic and
 * are mounted above before this — they intentionally aren't subject
 * to the general API rate limit.
 */
app.use(apiRateLimiter);

app.get("/health", (_req, res) => {
  res.status(200).json({
    status: "ok",
    service: "rental-escrow-api",
  });
});

app.use("/auth", authRoutes);
app.use("/items", itemRoutes);
app.use(inspectionRoutes);
app.use("/rentals", rentalRoutes);
app.use("/payments", paymentRoutes);
app.use(damageClaimRoutes);
app.use(payoutRoutes);
app.use(aiRoutes);

export default app;