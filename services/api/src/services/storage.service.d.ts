export declare function uploadItemImage(file: Buffer, filePath: string, contentType: string): Promise<{
    id: string;
    path: string;
    fullPath: string;
}>;
export declare function deleteItemImage(filePath: string): Promise<void>;
export declare function createItemImageSignedUrl(filePath: string, expiresInSeconds?: number): Promise<string>;
export declare function uploadInspectionVideo(file: Buffer, filePath: string, contentType: string): Promise<{
    id: string;
    path: string;
    fullPath: string;
}>;
export declare function deleteInspectionVideo(filePath: string): Promise<void>;
export declare function downloadInspectionVideo(filePath: string): Promise<Buffer<ArrayBuffer>>;
//# sourceMappingURL=storage.service.d.ts.map