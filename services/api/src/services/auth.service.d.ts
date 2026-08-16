import { UserRole } from "@prisma/client";
interface SignupInput {
    name: string;
    email: string;
    password: string;
    phone?: string;
    role?: UserRole;
}
export declare function signupUser(input: SignupInput): Promise<{
    user: {
        id: string;
        createdAt: Date;
        name: string;
        email: string;
        phone: string | null;
        role: import("@prisma/client").$Enums.UserRole;
        verified: boolean;
        rating: import("@prisma/client/runtime/client").Decimal | null;
        updatedAt: Date;
    };
}>;
export declare function loginUser(email: string, password: string): Promise<{
    user: {
        id: string;
        createdAt: Date;
        name: string;
        email: string;
        phone: string | null;
        role: import("@prisma/client").$Enums.UserRole;
        verified: boolean;
        rating: import("@prisma/client/runtime/client").Decimal | null;
        updatedAt: Date;
    };
    session: import("@supabase/supabase-js").AuthSession;
}>;
export declare function getCurrentUser(userId: string): Promise<{
    id: string;
    createdAt: Date;
    name: string;
    email: string;
    phone: string | null;
    role: import("@prisma/client").$Enums.UserRole;
    verified: boolean;
    rating: import("@prisma/client/runtime/client").Decimal | null;
    updatedAt: Date;
}>;
export {};
//# sourceMappingURL=auth.service.d.ts.map