
import { apiPost } from "./api";

export async function uploadSurveyImage(file, surveyId, section) {
  if (!file) {
    throw new Error("Please select an image.");
  }

  if (!file.type.startsWith("image/")) {
    throw new Error("Only image files are allowed.");
  }

  const MAX_FILE_SIZE = 10 * 1024 * 1024;

  if (file.size > MAX_FILE_SIZE) {
    throw new Error("Image size cannot exceed 10 MB.");
  }

  if (!surveyId) {
    throw new Error("Please save the survey before uploading images.");
  }

  const signatureData = await apiPost("/api/cloudinary/signature", {
    surveyId,
    section,
  });

  if (
    !signatureData?.success ||
    !signatureData.cloudName ||
    !signatureData.apiKey ||
    !signatureData.signature
  ) {
    throw new Error("Unable to prepare secure image upload.");
  }

  const uploadData = new FormData();

  uploadData.append("file", file);
  uploadData.append("api_key", signatureData.apiKey);
  uploadData.append("timestamp", String(signatureData.timestamp));
  uploadData.append("folder", signatureData.folder);
  uploadData.append("signature", signatureData.signature);

  const uploadUrl = `https://api.cloudinary.com/v1_1/${signatureData.cloudName}/image/upload`;

  const response = await fetch(uploadUrl, {
    method: "POST",
    body: uploadData,
  });

  const result = await response.json();

  if (!response.ok || !result.secure_url) {
    throw new Error(
      result?.error?.message || "Cloudinary image upload failed."
    );
  }

  return {
    url: result.secure_url,
    publicId: result.public_id,
    format: result.format,
    bytes: result.bytes,
    width: result.width,
    height: result.height,
    originalFilename: file.name,
    uploadedAt: new Date().toISOString(),
  };
}
