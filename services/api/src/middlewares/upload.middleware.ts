import multer from "multer";

const storage = multer.memoryStorage();

const imageFileFilter: multer.Options["fileFilter"] = (
  _req,
  file,
  cb,
) => {
  if (!file.mimetype.startsWith("image/")) {
    return cb(new Error("Only image files are allowed"));
  }

  cb(null, true);
};

const videoFileFilter: multer.Options["fileFilter"] = (
  _req,
  file,
  cb,
) => {
  if (!file.mimetype.startsWith("video/")) {
    return cb(new Error("Only video files are allowed"));
  }

  cb(null, true);
};

export const uploadImage = multer({
  storage,
  fileFilter: imageFileFilter,
});

export const uploadVideo = multer({
  storage,
  fileFilter: videoFileFilter,
});