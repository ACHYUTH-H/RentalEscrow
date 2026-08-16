import type { Request, Response, NextFunction } from "express";
export interface OptionalAuthenticatedRequest extends Request {
    user?: {
        id: string;
        email: string | undefined;
    };
}
export declare function optionalAuth(req: OptionalAuthenticatedRequest, _res: Response, next: NextFunction): Promise<void>;
//# sourceMappingURL=optional-auth.middleware.d.ts.map