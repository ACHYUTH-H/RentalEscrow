import type { Request, Response } from "express";
import {
  signupUser,
  loginUser,
  getCurrentUser as getCurrentUserService,
} from "../services/auth.service.js";
import type { AuthenticatedRequest } from "../middlewares/auth.middleware.js";
import { prisma } from "../lib/prisma.js";

export async function signup(req: Request, res: Response) {
  try {
    const { name, email, password, phone, role } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({
        message: "name, email and password are required",
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        message: "Password must be at least 8 characters",
      });
    }

    const result = await signupUser({
      name,
      email,
      password,
      phone,
      role,
    });

    return res.status(201).json({
      message: "Account created successfully",
      user: result.user,
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "PHONE_ALREADY_IN_USE") {
        return res.status(409).json({
          message: "This phone number is already in use",
        });
      }

      if (error.message === "EMAIL_ALREADY_IN_USE") {
        return res.status(409).json({
          message: "This email address is already in use",
        });
      }
    }

    console.error("Signup error:", error);

    return res.status(400).json({
      message:
        error instanceof Error
          ? error.message
          : "Unable to create account",
    });
  }
}

export async function login(req: Request, res: Response) {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        message: "email and password are required",
      });
    }

    const result = await loginUser(email, password);

    return res.status(200).json({
      message: "Login successful",
      user: result.user,
      session: result.session,
    });
  } catch (error) {
    console.error("Login error:", error);

    return res.status(401).json({
      message:
        error instanceof Error
          ? error.message
          : "Unable to login",
    });
  }
}
export async function getCurrentUser(
  req: AuthenticatedRequest,
  res: Response,
) {
  try {
    if (!req.user) {
      return res.status(401).json({
        message: "Authentication required",
      });
    }

    const user = await getCurrentUserService(req.user.id);

    return res.status(200).json({
      user,
    });
  } catch (error) {
    console.error("Get current user error:", error);

    return res.status(404).json({
      message:
        error instanceof Error
          ? error.message
          : "User profile not found",
    });
  }
}