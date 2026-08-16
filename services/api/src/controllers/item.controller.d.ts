import type { AuthenticatedRequest } from "../middlewares/auth.middleware.js";
import type { Request, Response } from "express";
import type { OptionalAuthenticatedRequest } from "../middlewares/optional-auth.middleware.js";
export declare function createItemController(req: AuthenticatedRequest, res: Response): Promise<Response<any, Record<string, any>>>;
export declare function listItems(_req: Request, res: Response): Promise<Response<any, Record<string, any>>>;
export declare function getItem(req: Request, res: Response): Promise<Response<any, Record<string, any>>>;
export declare function updateItemController(req: AuthenticatedRequest, res: Response): Promise<Response<any, Record<string, any>>>;
export declare function deleteItemController(req: AuthenticatedRequest, res: Response): Promise<Response<any, Record<string, any>>>;
export declare function uploadItemImageController(req: AuthenticatedRequest, res: Response): Promise<Response<any, Record<string, any>>>;
export declare function listItemImagesController(req: OptionalAuthenticatedRequest, res: Response): Promise<Response<any, Record<string, any>>>;
//# sourceMappingURL=item.controller.d.ts.map