import { Router, type Router as ExpressRouter } from "express";
import {
  signup,
  login,
  getCurrentUser,
} from "../controllers/auth.controller.js";
import { requireAuth } from "../middlewares/auth.middleware.js";

const router: ExpressRouter = Router();

router.post("/signup", signup);
router.post("/login", login);
router.get("/me", requireAuth, getCurrentUser);

export default router;