import { supabaseAdmin } from "../lib/supabase.js";
export async function optionalAuth(req, _res, next) {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader?.startsWith("Bearer ")) {
            next();
            return;
        }
        const token = authHeader.substring("Bearer ".length);
        const { data: { user }, } = await supabaseAdmin.auth.getUser(token);
        if (user) {
            req.user = {
                id: user.id,
                email: user.email,
            };
        }
        next();
    }
    catch {
        next();
    }
}
//# sourceMappingURL=optional-auth.middleware.js.map