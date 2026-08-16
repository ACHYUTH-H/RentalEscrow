import { Router } from "express";
import { signup, login, getCurrentUser, } from "../controllers/auth.controller.js";
import { requireAuth } from "../middlewares/auth.middleware.js";
const router = Router();
router.post("/signup", signup);
router.post("/login", login);
router.get("/me", requireAuth, getCurrentUser);
export default router;
//# sourceMappingURL=auth.routes.js.map