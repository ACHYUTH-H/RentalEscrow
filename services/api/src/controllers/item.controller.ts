import type { AuthenticatedRequest } from "../middlewares/auth.middleware.js";
import type { Request, Response } from "express";
import {
  createItem,
  listAvailableItems,
  getItemById,
  updateItem,
  deleteItem,
  createItemImage,
listItemImages,
} from "../services/item.service.js";

import {
  uploadItemImage,
  deleteItemImage,
  createItemImageSignedUrl,
} from "../services/storage.service.js";


import type {
  OptionalAuthenticatedRequest,
} from "../middlewares/optional-auth.middleware.js";

import { randomUUID } from "node:crypto";

export async function createItemController(
  req: AuthenticatedRequest,
  res: Response,
) {
  try {
    if (!req.user) {
      return res.status(401).json({
        message: "Authentication required",
      });
    }

    if (req.user.role !== "OWNER") {
      return res.status(403).json({
        message: "Only owners can create listings",
      });
    }

    const {
      title,
      description,
      category,
      brand,
      model,
      pricePerDay,
      depositAmount,
      location,
    } = req.body;

    if (
      !title ||
      !description ||
      !category ||
      pricePerDay === undefined ||
      depositAmount === undefined
    ) {
      return res.status(400).json({
        message:
          "title, description, category, pricePerDay and depositAmount are required",
      });
    }

    if (Number(pricePerDay) <= 0) {
      return res.status(400).json({
        message: "pricePerDay must be greater than 0",
      });
    }

    if (Number(depositAmount) <= 0) {
      return res.status(400).json({
        message: "depositAmount must be greater than 0",
      });
    }

    const item = await createItem({
      ownerId: req.user.id,
      title,
      description,
      category,
      brand,
      model,
      pricePerDay: Number(pricePerDay),
      depositAmount: Number(depositAmount),
      location,
    });

    return res.status(201).json({
      message: "Item created successfully",
      item,
    });
  } catch (error) {
    console.error("Create item error:", error);

    return res.status(500).json({
      message: "Unable to create item",
    });
  }
}

export async function listItems(
  _req: Request,
  res: Response,
) {
  try {
    const items = await listAvailableItems();

    // Only the first image needs a signed URL for a card thumbnail —
    // signing every image for every item in a list would be a lot of
    // unnecessary Storage round-trips.
    const itemsWithThumbnails = await Promise.all(
      items.map(async (item) => {
        const [firstImage, ...restImages] = item.images;

        if (!firstImage) {
          return item;
        }

        const signedUrl = await createItemImageSignedUrl(
          firstImage.storagePath,
        ).catch(() => undefined);

        return {
          ...item,
          images: [
            { ...firstImage, signedUrl },
            ...restImages,
          ],
        };
      }),
    );

    return res.status(200).json({
      items: itemsWithThumbnails,
    });
  } catch (error) {
    console.error("List items error:", error);

    return res.status(500).json({
      message: "Unable to retrieve items",
    });
  }
}

export async function getItem(
  req: Request,
  res: Response,
) {
  try {
    const { id } = req.params;

    if (typeof id !== "string") {
      return res.status(400).json({
        message: "Invalid item ID",
      });
    }

    const item = await getItemById(id);

    if (!item) {
      return res.status(404).json({
        message: "Item not found",
      });
    }

    const imagesWithUrls = await Promise.all(
      item.images.map(async (image) => ({
        ...image,
        signedUrl: await createItemImageSignedUrl(
          image.storagePath,
        ).catch(() => undefined),
      })),
    );

    return res.status(200).json({
      item: { ...item, images: imagesWithUrls },
    });
  } catch (error) {
    console.error("Get item error:", error);

    return res.status(500).json({
      message: "Unable to retrieve item",
    });
  }
}

export async function updateItemController(
  req: AuthenticatedRequest,
  res: Response,
) {
  try {
    if (!req.user) {
      return res.status(401).json({
        message: "Authentication required",
      });
    }

    if (req.user.role !== "OWNER") {
      return res.status(403).json({
        message: "Only owners can update listings",
      });
    }

    const { id } = req.params;

    if (typeof id !== "string") {
      return res.status(400).json({
        message: "Invalid item ID",
      });
    }

    const {
      title,
      description,
      category,
      brand,
      model,
      pricePerDay,
      depositAmount,
      location,
    } = req.body;

    if (
      pricePerDay !== undefined &&
      Number(pricePerDay) <= 0
    ) {
      return res.status(400).json({
        message: "pricePerDay must be greater than 0",
      });
    }

    if (
      depositAmount !== undefined &&
      Number(depositAmount) <= 0
    ) {
      return res.status(400).json({
        message: "depositAmount must be greater than 0",
      });
    }

    const updateData: {
      title?: string;
      description?: string;
      category?: string;
      brand?: string | null;
      model?: string | null;
      pricePerDay?: number;
      depositAmount?: number;
      location?: string | null;
    } = {};

    if (title !== undefined) {
      updateData.title = title;
    }

    if (description !== undefined) {
      updateData.description = description;
    }

    if (category !== undefined) {
      updateData.category = category;
    }

    if (brand !== undefined) {
      updateData.brand = brand;
    }

    if (model !== undefined) {
      updateData.model = model;
    }

    if (pricePerDay !== undefined) {
      updateData.pricePerDay = Number(pricePerDay);
    }

    if (depositAmount !== undefined) {
      updateData.depositAmount = Number(depositAmount);
    }

    if (location !== undefined) {
      updateData.location = location;
    }

    const item = await updateItem(
      id,
      req.user.id,
      updateData,
    );

    return res.status(200).json({
      message: "Item updated successfully",
      item,
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "ITEM_NOT_FOUND") {
        return res.status(404).json({
          message: "Item not found",
        });
      }

      if (error.message === "NOT_ITEM_OWNER") {
        return res.status(403).json({
          message: "You do not own this item",
        });
      }
    }

    console.error("Update item error:", error);

    return res.status(500).json({
      message: "Unable to update item",
    });
  }
}

export async function deleteItemController(
  req: AuthenticatedRequest,
  res: Response,
) {
  try {
    if (!req.user) {
      return res.status(401).json({
        message: "Authentication required",
      });
    }

    if (req.user.role !== "OWNER") {
      return res.status(403).json({
        message: "Only owners can delete listings",
      });
    }

    const { id } = req.params;

    if (typeof id !== "string") {
      return res.status(400).json({
        message: "Invalid item ID",
      });
    }

    await deleteItem(id, req.user.id);

    return res.status(200).json({
      message: "Item deleted successfully",
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "ITEM_NOT_FOUND") {
        return res.status(404).json({
          message: "Item not found",
        });
      }

      if (error.message === "NOT_ITEM_OWNER") {
        return res.status(403).json({
          message: "You do not own this item",
        });
      }
    }

    console.error("Delete item error:", error);

    return res.status(500).json({
      message: "Unable to delete item",
    });
  }
}
export async function uploadItemImageController(
  req: AuthenticatedRequest,
  res: Response,
) {
  let uploadedStoragePath: string | null = null;

  try {
    if (!req.user) {
      return res.status(401).json({
        message: "Authentication required",
      });
    }

    if (req.user.role !== "OWNER") {
      return res.status(403).json({
        message: "Only owners can upload item images",
      });
    }

    const { id } = req.params;

    if (typeof id !== "string") {
      return res.status(400).json({
        message: "Invalid item ID",
      });
    }

    const item = await getItemById(id);

    if (!item) {
      return res.status(404).json({
        message: "Item not found",
      });
    }

    if (item.ownerId !== req.user.id) {
      return res.status(403).json({
        message: "You do not own this item",
      });
    }

    const file = req.file;

    if (!file) {
      return res.status(400).json({
        message: "Image file is required",
      });
    }

    const extension =
      file.originalname.split(".").pop()?.toLowerCase() || "jpg";

    const storagePath =
      `${req.user.id}/${id}/${randomUUID()}.${extension}`;

    uploadedStoragePath = storagePath;

    await uploadItemImage(
      file.buffer,
      storagePath,
      file.mimetype,
    );

    const image = await createItemImage(
      id,
      storagePath,
    );

    return res.status(201).json({
      message: "Item image uploaded successfully",
      image,
    });
  } catch (error) {
    console.error("Upload item image error:", error);

    if (uploadedStoragePath) {
      try {
        await deleteItemImage(uploadedStoragePath);
      } catch (cleanupError) {
        console.error(
          "Failed to clean up uploaded image:",
          cleanupError,
        );
      }
    }

    return res.status(500).json({
      message: "Unable to upload item image",
    });
  }
}
export async function listItemImagesController(
  req: OptionalAuthenticatedRequest,
  res: Response,
) {
  try {
    const { id } = req.params;

    if (typeof id !== "string") {
      return res.status(400).json({
        message: "Invalid item ID",
      });
    }

    const item = await getItemById(id);

    if (!item) {
      return res.status(404).json({
        message: "Item not found",
      });
    }

    const publicStatuses = ["AVAILABLE", "RENTED"];

    const isPublic = publicStatuses.includes(item.status);

    if (!isPublic) {
      if (!req.user) {
        return res.status(401).json({
          message: "Authentication required",
        });
      }

      if (item.ownerId !== req.user.id) {
        return res.status(403).json({
          message: "You do not have access to this item's images",
        });
      }
    }

    const images = await listItemImages(id);

    const imagesWithUrls = await Promise.all(
      images.map(async (image) => {
        const signedUrl =
          await createItemImageSignedUrl(image.storagePath);

        return {
          id: image.id,
          itemId: image.itemId,
          sortOrder: image.sortOrder,
          createdAt: image.createdAt,
          url: signedUrl,
        };
      }),
    );

    return res.status(200).json({
      images: imagesWithUrls,
    });
  } catch (error) {
    console.error("List item images error:", error);

    return res.status(500).json({
      message: "Unable to retrieve item images",
    });
  }
}