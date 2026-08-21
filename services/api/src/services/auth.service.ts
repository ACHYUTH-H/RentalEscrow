import { supabaseAdmin } from "../lib/supabase.js";
import { Prisma, UserRole } from "@prisma/client";
import { prisma } from "../lib/prisma.js";



interface SignupInput {
  name: string;
  email: string;
  password: string;
  phone?: string;
  role?: UserRole;
}

export async function signupUser(input: SignupInput) {
  const {
    name,
    email,
    password,
    phone,
    role = UserRole.RENTER,
  } = input;

  if (role === UserRole.ADMIN) {
    throw new Error("Admin accounts cannot be created through signup");
  }

  // Pre-validate uniqueness before touching Supabase so an obviously
  // doomed signup never creates an authentication account we'd have
  // to roll back.
  const existingByPhone = phone
    ? await prisma.user.findUnique({ where: { phone } })
    : null;

  if (existingByPhone) {
    throw new Error("PHONE_ALREADY_IN_USE");
  }

  const existingByEmail = await prisma.user.findUnique({
    where: { email },
  });

  if (existingByEmail) {
    throw new Error("EMAIL_ALREADY_IN_USE");
  }

  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });

  if (error || !data.user) {
    throw new Error(error?.message || "Unable to create authentication account");
  }

  const authUser = data.user;

  try {
    const user = await prisma.user.create({
      data: {
        id: authUser.id,
        name,
        email,
        phone: phone ?? null,
        role,
      },
    });

    return {
      user,
    };
  } catch (error) {
    // Compensating action:
    // if the application user cannot be created,
    // remove the Supabase Auth user so we don't leave
    // an orphaned authentication account.
    await supabaseAdmin.auth.admin.deleteUser(authUser.id);

    // A race between the pre-check above and this insert can still
    // hit the unique constraint (e.g. two concurrent signups with the
    // same phone) — surface it as the same friendly error code rather
    // than a raw Prisma message.
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const target = error.meta?.target;
      const targetFields = Array.isArray(target)
        ? target
        : typeof target === "string"
          ? [target]
          : [];

      if (targetFields.includes("phone")) {
        throw new Error("PHONE_ALREADY_IN_USE");
      }

      if (targetFields.includes("email")) {
        throw new Error("EMAIL_ALREADY_IN_USE");
      }
    }

    throw error;
  }
}

export async function loginUser(
  email: string,
  password: string,
) {
  const { data, error } = await supabaseAdmin.auth.signInWithPassword({
    email,
    password,
  });

  if (error || !data.user || !data.session) {
    throw new Error(error?.message || "Invalid email or password");
  }

  const user = await prisma.user.findUnique({
    where: {
      id: data.user.id,
    },
  });

  if (!user) {
    throw new Error("Application user profile not found");
  }

  return {
    user,
    session: data.session,
  };
}
export async function getCurrentUser(userId: string) {
  const user = await prisma.user.findUnique({
    where: {
      id: userId,
    },
  });

  if (!user) {
    throw new Error("Application user profile not found");
  }

  return user;
}