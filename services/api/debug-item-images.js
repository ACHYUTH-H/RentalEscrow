import "dotenv/config";
import { prisma } from "./src/lib/prisma.js";
import { supabaseAdmin } from "./src/lib/supabase.js";
const itemId = "3c3cf6d2-d651-4334-a2cd-4446ac549be2";
const bucket = "equipment-images";
try {
    const images = await prisma.itemImage.findMany({
        where: {
            itemId,
        },
        orderBy: {
            sortOrder: "asc",
        },
    });
    console.log("Database images:", images.length);
    for (const image of images) {
        console.log("\n--- IMAGE ---");
        console.log("ID:", image.id);
        console.log("storagePath:", JSON.stringify(image.storagePath));
        console.log("path length:", image.storagePath.length);
        const { data, error } = await supabaseAdmin.storage
            .from(bucket)
            .createSignedUrl(image.storagePath, 3600);
        if (error) {
            console.log("SIGNED URL ERROR:", error.message);
        }
        else {
            console.log("SIGNED URL SUCCESS:", Boolean(data?.signedUrl));
        }
    }
}
catch (error) {
    console.error("Diagnostic error:", error);
}
finally {
    await prisma.$disconnect();
}
//# sourceMappingURL=debug-item-images.js.map