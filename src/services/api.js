
import { auth } from "../firebase";

const API_BASE_URL = "https://nextgen-survey-backend.adminnextgenprimewaysolution26.workers.dev";

// Get Firebase ID token of currently logged-in user
async function getAuthToken() {
  const currentUser = auth.currentUser;

  if (!currentUser) {
    throw new Error("Please login to continue.");
  }

  return await currentUser.getIdToken();
}

// Common API request handler
async function apiRequest(endpoint, options = {}) {
  const token = await getAuthToken();

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  const data = await response.json();

  if (!response.ok || data.success === false) {
    throw new Error(data.message || "Something went wrong.");
  }

  return data;
}

// GET request
export async function apiGet(endpoint) {
  return apiRequest(endpoint, {
    method: "GET",
  });
}

// POST request
export async function apiPost(endpoint, body = {}) {
  return apiRequest(endpoint, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

// PUT request
export async function apiPut(endpoint, body = {}) {
  return apiRequest(endpoint, {
    method: "PUT",
    body: JSON.stringify(body),
  });
}

export default {
  get: apiGet,
  post: apiPost,
  put: apiPut,
};
