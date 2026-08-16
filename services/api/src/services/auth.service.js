import { supabaseAdmin } from "../lib/supabase.js";
import { UserRole } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
export async function signupUser(input) {
    const { name, email, password, phone, role = UserRole.RENTER, } = input;
    if (role === UserRole.ADMIN) {
        throw new Error("Admin accounts cannot be created through signup");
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
    }
    catch (error) {
        // Compensating action:
        // if the application user cannot be created,
        // remove the Supabase Auth user so we don't leave
        // an orphaned authentication account.
        await supabaseAdmin.auth.admin.deleteUser(authUser.id);
        throw error;
    }
}
export async function loginUser(email, password) {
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
export async function getCurrentUser(userId) {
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
//# sourceMappingURL=auth.service.js.map