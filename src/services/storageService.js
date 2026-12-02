
import { auth, storage } from "../firebase";

import {
  ref,
  uploadBytes,
  getDownloadURL,
} from "firebase/storage";

const MAX_IMAGE_SIZE = 10 * 1024 * 1024;

export const uploadSurveyImage = async ({
  file,
  surveyId,
  section,
}) => {
  if (!auth.currentUser) {
    throw new Error("Please login before uploading photos.");
  }

  if (!file || !file.type.startsWith("image/")) {
    throw new Error("Only image files are allowed.");
  }

  if (file.size > MAX_IMAGE_SIZE) {
    throw new Error("Image size must not exceed 10 MB.");
  }

  if (!surveyId) {
    throw new Error("Survey ID is required for photo upload.");
  }

  const uid = auth.currentUser.uid;

  const safeSection = section.replace(/[^a-zA-Z0-9_-]/g, "_");
  const safeFileName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");

  const uniqueFileName =
    `${Date.now()}_${crypto.randomUUID()}_${safeFileName}`;

  const storagePath =
    `users/${uid}/surveys/${surveyId}/${safeSection}/${uniqueFileName}`;

  const storageRef = ref(storage, storagePath);

  const snapshot = await uploadBytes(storageRef, file, {
    contentType: file.type,
    customMetadata: {
      surveyId,
      uploadedBy: uid,
      section: safeSection,
    },
  });

  const downloadURL = await getDownloadURL(snapshot.ref);

  return {
    name: file.name,
    url: downloadURL,
    path: storagePath,
    contentType: file.type,
    size: file.size,
  };
};
s