import { Router, type Router as ExpressRouter } from "express";

import {
  createItemController,
  listItems,
  getItem,
  updateItemController,
  deleteItemController,
  uploadItemImageController,
  listItemImagesController,
} from "../controllers/item.controller.js";

import { optionalAuth } from "../middlewares/optional-auth.middleware.js";

import { requireAuth } from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";

import {
  createItemSchema,
  updateItemSchema,
} from "../validators/item.validator.js";
import { uploadImage } from "../middlewares/upload.middleware.js";
const router: ExpressRouter = Router();

router.get("/", listItems);
router.get(
  "/:id/images",
  optionalAuth,
  listItemImagesController,
);
router.get("/:id", getItem);
router.post(
  "/",
  requireAuth,
  validate(createItemSchema),
  createItemController,
);

router.patch(
  "/:id",
  requireAuth,
  validate(updateItemSchema),
  updateItemController,
);

router.delete(
  "/:id",
  requireAuth,
  deleteItemController,
);

router.post(
  "/:id/images",
  requireAuth,
  uploadImage.single("file"),
  uploadItemImageController,
);


export default router;