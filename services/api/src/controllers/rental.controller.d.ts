import type { AuthenticatedRequest } from "../middlewares/auth.middleware.js";
import type { Response } from "express";
export declare function createRentalController(req: AuthenticatedRequest, res: Response): Promise<Response<any, Record<string, any>>>;
export declare function acceptRentalController(req: AuthenticatedRequest, res: Response): Promise<Response<any, Record<string, any>>>;
//# sourceMappingURL=rental.controller.d.ts.map