import type { AuthenticatedRequest } from "../middlewares/auth.middleware.js";
import type { Response } from "express";
export declare function createRentalPaymentOrderController(req: AuthenticatedRequest, res: Response): Promise<Response<any, Record<string, any>>>;
export declare function verifyRentalPaymentController(req: AuthenticatedRequest, res: Response): Promise<Response<any, Record<string, any>>>;
//# sourceMappingURL=payment.controller.d.ts.map