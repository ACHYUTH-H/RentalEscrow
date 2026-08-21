import rateLimit from "express-rate-limit";

/**
 * Applied globally in app.ts. Generous — this is the backstop against
 * abuse/scraping, not the primary defense for sensitive endpoints.
 */
export const apiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message: "Too many requests. Please try again later.",
  },
});

/**
 * Auth endpoints (signup/login) are a common brute-force/credential-
 * stuffing target, so they get a much tighter window than the rest
 * of the API.
 */
export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message:
      "Too many authentication attempts. Please try again later.",
  },
});

/**
 * Payment order creation/verification is where a failed brute-force
 * would be most costly (hammering Razorpay), so it gets its own
 * tighter limit distinct from the general API ceiling.
 */
export const paymentRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message:
      "Too many payment requests. Please try again later.",
  },
});
