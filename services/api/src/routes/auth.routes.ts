import { Router, type Router as ExpressRouter } from "express";
import {
  signup,
  login,
  getCurrentUser,
} from "../controllers/auth.controller.js";
import { requireAuth } from "../middlewares/auth.middleware.js";
import { authRateLimiter } from "../middlewares/rate-limit.middleware.js";

const router: ExpressRouter = Router();

router.post("/signup", authRateLimiter, signup);
router.post("/login", authRateLimiter, login);
router.get("/me", requireAuth, getCurrentUser);

export default router;