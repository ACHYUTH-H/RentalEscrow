import { supabaseAdmin } from "../lib/supabase.js";

const ITEM_IMAGES_BUCKET = "equipment-images";
const INSPECTION_VIDEOS_BUCKET = "inspection-videos";

export async function uploadItemImage(
  file: Buffer,
  filePath: string,
  contentType: string,
) {
  const { data, error } = await supabaseAdmin.storage
    .from(ITEM_IMAGES_BUCKET)
    .upload(filePath, file, {
      contentType,
      upsert: false,
    });

  if (error) {
    throw new Error(`Storage upload failed: ${error.message}`);
  }

  return data;
}

export async function deleteItemImage(
  filePath: string,
) {
  const { error } = await supabaseAdmin.storage
    .from(ITEM_IMAGES_BUCKET)
    .remove([filePath]);

  if (error) {
    throw new Error(`Storage cleanup failed: ${error.message}`);
  }
}
export async function createItemImageSignedUrl(
  filePath: string,
  expiresInSeconds = 3600,
) {
  
  const { data, error } = await supabaseAdmin.storage
    .from(ITEM_IMAGES_BUCKET)
    .createSignedUrl(filePath, expiresInSeconds);

  if (error) {
    throw new Error(
      `Unable to create image signed URL: ${error.message}`,
    );
  }

  return data.signedUrl;
}
export async function uploadInspectionVideo(
  file: Buffer,
  filePath: string,
  contentType: string,
) {
  const { data, error } = await supabaseAdmin.storage
    .from(INSPECTION_VIDEOS_BUCKET)
    .upload(filePath, file, {
      contentType,
      upsert: false,
    });

  if (error) {
    throw new Error(
      `Inspection video upload failed: ${error.message}`,
    );
  }

  return data;
}

export async function deleteInspectionVideo(
  filePath: string,
) {
  const { error } = await supabaseAdmin.storage
    .from(INSPECTION_VIDEOS_BUCKET)
    .remove([filePath]);

  if (error) {
    throw new Error(
      `Inspection video cleanup failed: ${error.message}`,
    );
  }
}


export async function downloadInspectionVideo(
  filePath: string,
) {
  const { data, error } = await supabaseAdmin.storage
    .from(INSPECTION_VIDEOS_BUCKET)
    .download(filePath);

  if (error) {
    throw new Error(
      `Inspection video download failed: ${error.message}`,
    );
  }

  return Buffer.from(await data.arrayBuffer());
}