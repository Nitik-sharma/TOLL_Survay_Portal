// ============================================================
// FIREBASE ADMIN SERVICE
// ============================================================
// This file contains all backend Firebase operations:
//
// 1. Generate Google OAuth access tokens.
// 2. Fetch employee details from Firestore.
// 3. Verify Firebase Authentication accounts.
// 4. Create Firebase Authentication accounts.
// 5. Send employee password setup emails.
// 6. Create employee approval requests.
// 7. Fetch employee approval requests.
// 8. Update employee approval status.
//
// IMPORTANT:
// All Firebase Admin operations are performed through the
// Cloudflare Worker backend. Never expose service account
// credentials or private keys to the frontend.
// ============================================================

// ============================================================
// IMPORTS
// ============================================================

// jose is used to create and sign JWT assertions for
// Google Service Account authentication.
import { importPKCS8, SignJWT } from "jose";

// Import backend environment variable types.
import type { Env } from "../types";

// ============================================================
// FIRESTORE USER INTERFACE
// ============================================================

// Represents an employee document stored in Firestore
// inside the "users" collection.
interface FirestoreUser {
  uid: string;
  email: string;
  name: string;
  role: string;
  isActive: boolean;
}

// ============================================================
// FIRESTORE DOCUMENT INTERFACE
// ============================================================

// Defines the Firestore REST API response structure
// for the employee user document.
interface FirestoreDocument {
  fields?: {
    email?: { stringValue?: string };
    name?: { stringValue?: string };
    role?: { stringValue?: string };
    isActive?: { booleanValue?: boolean };
  };
}

// ============================================================
// GOOGLE ACCESS TOKEN GENERATION
// ============================================================

// Generates a Google OAuth access token using the
// Firebase Service Account credentials.
//
// This token is required to access Firestore and
// Firebase Authentication Admin REST APIs.
async function getGoogleAccessToken(env: Env): Promise<string> {
  // Convert escaped newline characters into actual newlines
  // in the service account private key.
  const privateKey = env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n").trim();

  // Import the private key using RS256 algorithm.
  const key = await importPKCS8(privateKey, "RS256");

  // Current Unix timestamp in seconds.
  const now = Math.floor(Date.now() / 1000);

  // Create a signed JWT assertion for Google OAuth.
  const assertion = await new SignJWT({
    scope:
      "https://www.googleapis.com/auth/datastore " +
      "https://www.googleapis.com/auth/identitytoolkit",
  })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(env.FIREBASE_CLIENT_EMAIL)
    .setAudience("https://oauth2.googleapis.com/token")
    .setIssuedAt(now)
    .setExpirationTime(now + 3600)
    .sign(key);

  // Exchange the signed JWT for a Google access token.
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });

  // Stop execution if Google rejects the token request.
  if (!response.ok) {
    throw new Error(`Google token request failed: ${response.status}`);
  }

  // Read the returned access token.
  const data = (await response.json()) as {
    access_token?: string;
  };

  // Ensure Google actually returned an access token.
  if (!data.access_token) {
    throw new Error("Google access token was not returned");
  }

  return data.access_token;
}

// ============================================================
// FETCH EMPLOYEE FROM FIRESTORE
// ============================================================

// Fetches an employee document using their Firebase UID.
//
// Collection: users
// Document ID: Firebase UID
//
// Returns null if the employee document does not exist.
export async function getFirestoreUser(
  env: Env,
  uid: string,
): Promise<FirestoreUser | null> {
  // Generate Google access token.
  const accessToken = await getGoogleAccessToken(env);

  // Construct Firestore document URL.
  const url =
    `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}` +
    `/databases/(default)/documents/users/` +
    encodeURIComponent(uid);

  // Request employee document from Firestore.
  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  // Return null if employee document does not exist.
  if (response.status === 404) {
    return null;
  }

  // Handle other Firestore API errors.
  if (!response.ok) {
    throw new Error(`Firestore request failed: ${response.status}`);
  }

  // Read Firestore response only once.
  const document = (await response.json()) as FirestoreDocument;
  const fields = document.fields;

  // Return null if document has no fields.
  if (!fields) {
    return null;
  }

  // Convert Firestore fields into application user object.
  return {
    uid,
    email: fields.email?.stringValue ?? "",
    name: fields.name?.stringValue ?? "",
    role: fields.role?.stringValue?.trim() ?? "",
    isActive: fields.isActive?.booleanValue ?? false,
  };
}

// ============================================================
// FIREBASE AUTHENTICATION ACCOUNT INTERFACE
// ============================================================

// Represents an account returned by Firebase Auth lookup.
export interface FirebaseAuthAccount {
  localId: string;
  email?: string;
  disabled?: boolean;
  validSince?: string;
}

// ============================================================
// FETCH FIREBASE AUTHENTICATION ACCOUNT
// ============================================================

// Looks up an existing Firebase Authentication account
// using its Firebase UID.
//
// This function checks whether the account exists.
// It does not create or modify the account.

export async function getFirebaseAuthAccount(
  env: Env,
  uid: string,
): Promise<FirebaseAuthAccount | null> {
  const accessToken = await getGoogleAccessToken(env);

  const response = await fetch(
    `https://identitytoolkit.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/accounts:lookup`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        localId: [uid],
      }),
    },
  );

  const data = (await response.json()) as {
    users?: FirebaseAuthAccount[];
    error?: {
      message?: string;
    };
  };

  if (!response.ok) {
    if (data.error?.message === "USER_NOT_FOUND") {
      return null;
    }

    console.error(
      "Firebase account lookup failed:",
      response.status,
      data.error,
    );
    throw new Error(`Firebase account lookup failed: ${response.status}`);
  }

  return data.users?.find((user) => user.localId === uid) ?? null;
}


// ============================================================
// FIREBASE EMPLOYEE ACCOUNT CREATION
// ============================================================

// Input required to create a new Firebase employee account.
interface CreateFirebaseUserInput {
  email: string;
  name: string;
}

// Firebase account creation response.
interface CreatedFirebaseUser {
  localId: string;
  email: string;
}

// ============================================================
// GENERATE TEMPORARY PASSWORD
// ============================================================

// Generates a cryptographically random temporary password.
//
// The password is used only to create the Firebase account.
// It is never stored in Firestore or sent to the employee.
function generateTemporaryPassword(): string {
  // Generate 32 cryptographically secure random bytes.
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);

  // Convert random bytes into a hexadecimal string.
  const randomPart = Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");

  return `N!${randomPart}a9`;
}

// ============================================================
// CREATE FIREBASE AUTHENTICATION ACCOUNT
// ============================================================

// Creates an employee account in Firebase Authentication.
//
// IMPORTANT:
// This function should only be called after a valid CEO
// approval has been verified by the backend route.
export async function createFirebaseAuthUser(
  env: Env,
  input: CreateFirebaseUserInput,
): Promise<CreatedFirebaseUser> {
  // Generate a secure temporary password.
  const temporaryPassword = generateTemporaryPassword();

  // Call Firebase Authentication signUp API.
  const response = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${encodeURIComponent(env.FIREBASE_WEB_API_KEY)}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: input.email,
        password: temporaryPassword,
        displayName: input.name,
        returnSecureToken: false,
      }),
    },
  );

  // Read Firebase account creation response.
  const data = (await response.json()) as {
    localId?: string;
    email?: string;
    error?: {
      message?: string;
    };
  };

  // Stop if Firebase account creation fails.
  if (!response.ok || !data.localId) {
    console.error("Firebase account creation failed:", data.error);

    throw new Error("Unable to create Firebase employee account");
  }

  // Return the newly generated Firebase UID and email.
  return {
    localId: data.localId,
    email: data.email ?? input.email,
  };
}

// ============================================================
// SEND EMPLOYEE PASSWORD SETUP EMAIL
// ============================================================

// Requests Firebase to send a password-reset email.
//
// The employee uses the link to set their own password.
// The actual password is never handled by the admin.
export async function sendEmployeePasswordSetupEmail(
  env: Env,
  email: string,
): Promise<void> {
  // Call Firebase Authentication sendOobCode API.
  const response = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=${encodeURIComponent(env.FIREBASE_WEB_API_KEY)}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        requestType: "PASSWORD_RESET",
        email,
      }),
    },
  );

  // Handle password setup email errors.
  if (!response.ok) {
    const error = await response.text();

    console.error("Firebase password setup email failed:", error);

    throw new Error("Unable to send employee password setup email");
  }
}

// ============================================================
// EMPLOYEE ADDRESS INTERFACE
// ============================================================

// Defines the single address structure used in the
// Employee Creation Request Form.
export interface EmployeeAddress {
  houseNo: string;
  street: string;
  city: string;
  district: string;
  state: string;
  pinCode: string;
}

// ============================================================
// EMPLOYEE REQUEST INPUT INTERFACE
// ============================================================

// Defines all details that Admin must submit
// when requesting a new employee account.
export interface EmployeeRequestInput {
  name: string;
  email: string;
  mobile: string;
  address: EmployeeAddress;
  designation: string;

  // Admin can request these employee roles.
  role: "SURVEYOR" | "OPERATION_HEAD" | "CEO";
}

// ============================================================
// FIRESTORE API RESPONSE INTERFACE
// ============================================================

// Represents the basic Firestore REST API response.
interface FirestoreApiResponse {
  name?: string;
  fields?: Record<string, unknown>;
}

// ============================================================
// FIRESTORE STRING VALUE HELPER
// ============================================================

// Firestore REST API requires values to be wrapped
// in their respective Firestore data types.
//
// This helper converts a normal string into Firestore
// stringValue format.
function firestoreString(value: string) {
  return { stringValue: value };
}

// ============================================================
// CREATE EMPLOYEE APPROVAL REQUEST
// ============================================================

// Saves a new employee request in Firestore.
//
// Collection: employeeRequests
// Initial status: PENDING
//
// requestedBy must come from the authenticated backend user,
// not from an untrusted frontend-supplied UID.
export async function createEmployeeRequest(
  env: Env,
  input: EmployeeRequestInput,
  requestedBy: string,
) {
  // Generate Google access token.
  const accessToken = await getGoogleAccessToken(env);

  // Firestore automatically creates the collection
  // when the first document is written.
  const url =
    `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}` +
    `/databases/(default)/documents/employeeRequests`;

  // Create the employee request document.
  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      fields: {
        // Employee personal information.
        name: firestoreString(input.name),
        email: firestoreString(input.email.toLowerCase()),
        mobile: firestoreString(input.mobile),

        // Employment information.
        designation: firestoreString(input.designation),
        role: firestoreString(input.role),

        // Employee's single address stored as a Firestore map.
        address: {
          mapValue: {
            fields: {
              houseNo: firestoreString(input.address.houseNo),
              street: firestoreString(input.address.street),
              city: firestoreString(input.address.city),
              district: firestoreString(input.address.district),
              state: firestoreString(input.address.state),
              pinCode: firestoreString(input.address.pinCode),
            },
          },
        },

        // Approval workflow information.
        status: firestoreString("PENDING"),
        requestedBy: firestoreString(requestedBy),

        // Record the request creation timestamp.
        requestedAt: {
          timestampValue: new Date().toISOString(),
        },

        // These fields remain empty until CEO reviews the request.
        reviewedBy: { nullValue: null },
        reviewedAt: { nullValue: null },
        rejectionReason: { nullValue: null },
      },
    }),
  });

  // Read Firestore API response.
  const data = (await response.json()) as FirestoreApiResponse;

  // Stop if Firestore did not create the document.
  if (!response.ok || !data.name) {
    console.error("Employee request creation failed:", data);

    throw new Error("Unable to create employee request");
  }

  // Extract the auto-generated Firestore document ID.
  const requestId = data.name.split("/").pop();

  return { requestId };
}

// ============================================================
// FETCH EMPLOYEE APPROVAL REQUESTS
// ============================================================

// Retrieves employee requests filtered by their status.
//
// Default status: PENDING
//
// This helper should only be exposed through an API route
// protected by the CEO role.
export async function getEmployeeRequests(env: Env, status = "PENDING") {
  // Generate Google access token.
  const accessToken = await getGoogleAccessToken(env);

  // Firestore structured query endpoint.
  const url =
    `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}` +
    `/databases/(default)/documents:runQuery`;

  // Request employee documents matching the given status.
  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: "employeeRequests" }],

        // Only fetch requests having the requested status.
        where: {
          fieldFilter: {
            field: { fieldPath: "status" },
            op: "EQUAL",
            value: firestoreString(status),
          },
        },

        // Show newest employee requests first.
        orderBy: [
          {
            field: { fieldPath: "requestedAt" },
            direction: "DESCENDING",
          },
        ],
      },
    }),
  });

  // Handle Firestore query errors and display the actual reason.
  if (!response.ok) {
    const errorDetails = await response.text();

    console.error("Firestore Query Error:", response.status, errorDetails);

    throw new Error(`Unable to fetch employee requests: ${response.status}`);
  }

  // Read the returned Firestore documents.
  const data = (await response.json()) as Array<{
    document?: FirestoreApiResponse;
  }>;

  // Remove empty query results and return document data.
  return data
    .filter((item) => item.document)
    .map((item) => {
      const document = item.document!;
      const fields = document.fields ?? {};

      return {
        id: document.name?.split("/").pop(),
        fields,
      };
    });
}

// ============================================================
// UPDATE EMPLOYEE REQUEST APPROVAL STATUS
// ============================================================

// Updates an employee request after CEO review.
//
// Allowed statuses:
// APPROVED
// REJECTED
//
// This helper should only be called by a protected CEO API
// route after verifying that the request is still PENDING.
export async function updateEmployeeRequest(
  env: Env,
  requestId: string,
  status: "APPROVED" | "REJECTED",
  reviewedBy: string,
  rejectionReason?: string,
) {
  // Validate the document ID before using it in the URL.
  if (!/^[a-zA-Z0-9_-]+$/.test(requestId)) {
    throw new Error("Invalid employee request ID");
  }

  // Generate Google access token.
  const accessToken = await getGoogleAccessToken(env);

  // Build the Firestore document URL.
  //
  // updateMask ensures that only approval-related fields
  // are modified; employee details remain unchanged.
  const url =
    `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}` +
    `/databases/(default)/documents/employeeRequests/${encodeURIComponent(requestId)}` +
    `?updateMask.fieldPaths=status` +
    `&updateMask.fieldPaths=reviewedBy` +
    `&updateMask.fieldPaths=reviewedAt` +
    `&updateMask.fieldPaths=rejectionReason`;

  // Update the employee request document.
  const response = await fetch(url, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      fields: {
        // Store the new approval decision.
        status: firestoreString(status),

        // Store the UID of the CEO who reviewed the request.
        reviewedBy: firestoreString(reviewedBy),

        // Record the review timestamp.
        reviewedAt: {
          timestampValue: new Date().toISOString(),
        },

        // Save rejection reason if supplied.
        // Otherwise keep the field empty.
        rejectionReason: rejectionReason
          ? firestoreString(rejectionReason)
          : { nullValue: null },
      },
    }),
  });

  // Handle Firestore update errors.
  if (!response.ok) {
    const error = await response.text();

    console.error("Employee request update failed:", error);

    throw new Error("Unable to update employee request");
  }

  return { success: true };
}

// ============================================================
// FETCH A SINGLE EMPLOYEE REQUEST BY ID
// ============================================================

// Retrieves one employee request using its Firestore document ID.
// Also returns updateTime so the approval route can detect
// whether another request update happened in the meantime.

export async function getEmployeeRequestById(env: Env, requestId: string) {
  // Validate the document ID before constructing the URL.
  if (!/^[a-zA-Z0-9_-]+$/.test(requestId)) {
    throw new Error("Invalid employee request ID");
  }

  // Generate Google access token.
  const accessToken = await getGoogleAccessToken(env);

  // Build the Firestore document URL.
  const url =
    `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}` +
    `/databases/(default)/documents/employeeRequests/${encodeURIComponent(requestId)}`;

  // Fetch the requested document.
  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  // Return null if the request does not exist.
  if (response.status === 404) {
    return null;
  }

  // Handle Firestore API errors.
  if (!response.ok) {
    throw new Error("Unable to fetch employee request");
  }

  // Read the Firestore document.
  const document = (await response.json()) as {
    name?: string;
    updateTime?: string;
    fields?: Record<string, any>;
  };

  // Return the document ID, version and fields.
  return {
    id: requestId,
    updateTime: document.updateTime,
    fields: document.fields ?? {},
  };
}

// ============================================================
// CREATE EMPLOYEE PROFILE IN FIRESTORE
// ============================================================

// Creates the employee profile in the "users" collection.
// This function must only be called after CEO approval
// and successful Firebase Authentication account creation.

export async function createFirestoreUserProfile(
  env: Env,
  uid: string,
  input: EmployeeRequestInput,
) {
  // Generate Google access token.
  const accessToken = await getGoogleAccessToken(env);

  // Create the employee document using Firebase UID as document ID.
  const url =
    `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}` +
    `/databases/(default)/documents/users?documentId=${encodeURIComponent(uid)}`;

  // Create the employee profile.
  // POST with documentId creates a new document and does not
  // overwrite an existing employee profile.
  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      fields: {
        uid: firestoreString(uid),
        email: firestoreString(input.email.toLowerCase()),
        name: firestoreString(input.name),
        mobile: firestoreString(input.mobile),
        designation: firestoreString(input.designation),
        role: firestoreString(input.role),

        // Store the employee's single structured address.
        address: {
          mapValue: {
            fields: {
              houseNo: firestoreString(input.address.houseNo),
              street: firestoreString(input.address.street),
              city: firestoreString(input.address.city),
              district: firestoreString(input.address.district),
              state: firestoreString(input.address.state),
              pinCode: firestoreString(input.address.pinCode),
            },
          },
        },

        // Newly approved employees are activated.
        isActive: {
          booleanValue: true,
        },

        // Record employee creation timestamp.
        createdAt: {
          timestampValue: new Date().toISOString(),
        },
      },
    }),
  });

  // Handle profile creation errors.
  if (!response.ok) {
    const error = await response.text();

    console.error("Firestore employee profile creation failed:", error);

    throw new Error("Unable to create employee Firestore profile");
  }

  return {
    success: true,
    uid,
  };
}

/* ============================================================
   ADMIN: FETCH ALL SURVEYORS
   ============================================================ */

// Fetch only SURVEYOR profiles from Firestore.
export async function getAllSurveyors(env: Env) {
  const accessToken = await getGoogleAccessToken(env);

  const url =
    `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}` +
    `/databases/(default)/documents:runQuery`;

  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: "users" }],
        where: {
          fieldFilter: {
            field: { fieldPath: "role" },
            op: "EQUAL",
            value: firestoreString("SURVEYOR"),
          },
        },
      },
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    console.error("Surveyor fetch failed:", error);
    throw new Error("Unable to fetch surveyors.");
  }

  const data = (await response.json()) as Array<{
    document?: {
      name?: string;
      fields?: Record<string, any>;
    };
  }>;

  return data
    .filter((item) => item.document)
    .map((item) => {
      const document = item.document!;
      const fields = document.fields ?? {};

      const address = fields.address?.mapValue?.fields ?? {};

      return {
        uid: fields.uid?.stringValue ?? "",
        name: fields.name?.stringValue ?? "",
        email: fields.email?.stringValue ?? "",
        mobile: fields.mobile?.stringValue ?? "",
        designation: fields.designation?.stringValue ?? "",
        role: fields.role?.stringValue ?? "",
        isActive: fields.isActive?.booleanValue ?? false,
        address: {
          houseNo: address.houseNo?.stringValue ?? "",
          street: address.street?.stringValue ?? "",
          city: address.city?.stringValue ?? "",
          district: address.district?.stringValue ?? "",
          state: address.state?.stringValue ?? "",
          pinCode: address.pinCode?.stringValue ?? "",
        },
        createdAt: fields.createdAt?.timestampValue ?? null,
      };
    });
}

/* ============================================================
   ADMIN: DELETE FIREBASE AUTH ACCOUNT
   ============================================================ */

// Uses the backend service account to delete a specific UID.
// Never expose this function to the frontend directly.
export async function deleteFirebaseAuthUser(env: Env, uid: string) {
  const accessToken = await getGoogleAccessToken(env);

  const url =
    `https://identitytoolkit.googleapis.com/v1/projects/` +
    `${env.FIREBASE_PROJECT_ID}/accounts:delete`;

  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      localId: uid,
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    console.error("Firebase Auth deletion failed:", error);
    throw new Error("Unable to delete Firebase authentication account.");
  }

  return { success: true };
}

/* ============================================================
   ADMIN: DELETE FIRESTORE EMPLOYEE PROFILE
   ============================================================ */

// Delete only the employee profile document.
// Survey history in other collections is not touched.
export async function deleteFirestoreUserProfile(env: Env, uid: string) {
  if (!/^[a-zA-Z0-9_-]+$/.test(uid)) {
    throw new Error("Invalid employee UID.");
  }

  const accessToken = await getGoogleAccessToken(env);

  const url =
    `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}` +
    `/databases/(default)/documents/users/${encodeURIComponent(uid)}`;

  const response = await fetch(url, {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!response.ok && response.status !== 404) {
    const error = await response.text();
    console.error("Firestore profile deletion failed:", error);
    throw new Error("Unable to delete employee Firestore profile.");
  }

  return { success: true };
}

/* ============================================================
   SURVEY MANAGEMENT SERVICES
   ============================================================ */

export interface SurveyDraftInput {
  sections: Record<string, unknown>;
  totalMonthlyCost?: number;
}

interface FirestoreValue {
  stringValue?: string;
  booleanValue?: boolean;
  integerValue?: string;
  doubleValue?: number;
  timestampValue?: string;
  nullValue?: null;
  mapValue?: { fields: Record<string, FirestoreValue> };
  arrayValue?: { values: FirestoreValue[] };
}

interface SurveyFirestoreDocument {
  name?: string;
  fields?: Record<string, FirestoreValue>;
  updateTime?: string;
}

// Convert normal JavaScript values into Firestore REST values.
function toFirestoreValue(value: unknown): FirestoreValue {
  if (value === null || value === undefined) {
    return { nullValue: null };
  }

  if (typeof value === "string") {
    return { stringValue: value };
  }

  if (typeof value === "boolean") {
    return { booleanValue: value };
  }

  if (typeof value === "number") {
    return Number.isInteger(value)
      ? { integerValue: String(value) }
      : { doubleValue: value };
  }

  if (Array.isArray(value)) {
    return {
      arrayValue: {
        values: value.map(toFirestoreValue),
      },
    };
  }

  if (typeof value === "object") {
    const fields: Record<string, FirestoreValue> = {};

    for (const [key, item] of Object.entries(value)) {
      fields[key] = toFirestoreValue(item);
    }

    return { mapValue: { fields } };
  }

  throw new Error("Unsupported survey data value.");
}

// Convert Firestore REST values back into JavaScript values.

function fromFirestoreValue(value: any): any {
  if (!value || typeof value !== "object") {
    return null;
  }

  if ("stringValue" in value) {
    return value.stringValue;
  }

  if ("integerValue" in value) {
    return Number(value.integerValue);
  }

  if ("doubleValue" in value) {
    return value.doubleValue;
  }

  if ("booleanValue" in value) {
    return value.booleanValue;
  }

  if ("timestampValue" in value) {
    return value.timestampValue;
  }

  if ("nullValue" in value) {
    return null;
  }

  if ("referenceValue" in value) {
    return value.referenceValue;
  }

  if ("geoPointValue" in value) {
    return value.geoPointValue;
  }

  if ("bytesValue" in value) {
    return value.bytesValue;
  }

  if ("arrayValue" in value) {
    const values = value.arrayValue?.values ?? [];
    return values.map((item: any) => fromFirestoreValue(item));
  }

  if ("mapValue" in value) {
    const fields = value.mapValue?.fields ?? {};
    const result: Record<string, any> = {};

    for (const [key, fieldValue] of Object.entries(fields)) {
      result[key] = fromFirestoreValue(fieldValue);
    }

    return result;
  }

  return null;
}

function decodeSurveyDocument(document: SurveyFirestoreDocument) {
  const fields = document.fields ?? {};
  const decoded: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(fields)) {
    decoded[key] = fromFirestoreValue(value);
  }

  return decoded;
}

function validateSurveyId(surveyId: string) {
  if (!/^[A-Z0-9_-]{10,80}$/.test(surveyId)) {
    throw new Error("Invalid survey ID.");
  }
}

function surveysCollectionUrl(env: Env) {
  return (
    `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}` +
    `/databases/(default)/documents/surveys`
  );
}

async function getSurveyDocument(
  env: Env,
  surveyId: string,
  accessToken: string,
) {
  validateSurveyId(surveyId);

  const response = await fetch(
    `${surveysCollectionUrl(env)}/${encodeURIComponent(surveyId)}`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  );

  if (response.status === 404) return null;

  if (!response.ok) {
    throw new Error("Unable to fetch survey.");
  }

  return (await response.json()) as SurveyFirestoreDocument;
}

// CREATE SURVEY DRAFT
export async function createSurveyDraft(
  env: Env,
  input: SurveyDraftInput,
  surveyor: {
    uid: string;
    name: string;
    email?: string;
  },
) {
  if (!input.sections || typeof input.sections !== "object") {
    throw new Error("Survey sections are required.");
  }

  const accessToken = await getGoogleAccessToken(env);

  const surveyId =
    `NGP-SUR-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-` +
    crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase();

  const now = new Date().toISOString();

  const fields: Record<string, FirestoreValue> = {
    surveyId: firestoreString(surveyId),
    surveyorUid: firestoreString(surveyor.uid),
    surveyorName: firestoreString(surveyor.name),
    surveyorEmail: firestoreString(surveyor.email ?? ""),
    sections: toFirestoreValue(input.sections),
    totalMonthlyCost: toFirestoreValue(input.totalMonthlyCost ?? 0),
    images: toFirestoreValue([]),
    status: firestoreString("DRAFT"),
    createdAt: { timestampValue: now },
    updatedAt: { timestampValue: now },
    submittedAt: { nullValue: null },
  };

  const response = await fetch(
    `${surveysCollectionUrl(env)}?documentId=${encodeURIComponent(surveyId)}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ fields }),
    },
  );

  if (!response.ok) {
    const error = await response.text();
    console.error("Survey draft creation failed:", error);
    throw new Error("Unable to create survey draft.");
  }

  return {
    surveyId,
    status: "DRAFT",
    createdAt: now,
  };
}

// UPDATE EXISTING DRAFT
export async function updateSurveyDraft(
  env: Env,
  surveyId: string,
  uid: string,
  input: SurveyDraftInput,
) {
  validateSurveyId(surveyId);

  const accessToken = await getGoogleAccessToken(env);
  const document = await getSurveyDocument(env, surveyId, accessToken);

  if (!document) {
    throw new Error("Survey not found.");
  }

  const current = decodeSurveyDocument(document);

  if (current.surveyorUid !== uid) {
    throw new Error("You cannot access this survey.");
  }

  if (current.status !== "DRAFT") {
    throw new Error("Only draft surveys can be edited.");
  }

  const now = new Date().toISOString();

  const response = await fetch(
    `${surveysCollectionUrl(env)}/${encodeURIComponent(surveyId)}` +
      `?updateMask.fieldPaths=sections` +
      `&updateMask.fieldPaths=totalMonthlyCost` +
      `&updateMask.fieldPaths=updatedAt`,
    {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        fields: {
          sections: toFirestoreValue(input.sections),
          totalMonthlyCost: toFirestoreValue(input.totalMonthlyCost ?? 0),
          updatedAt: { timestampValue: now },
        },
      }),
    },
  );

  if (!response.ok) {
    const error = await response.text();
    console.error("Survey draft update failed:", error);
    throw new Error("Unable to update survey draft.");
  }

  return {
    surveyId,
    status: "DRAFT",
    updatedAt: now,
  };
}

// SUBMIT SURVEY
export async function submitSurvey(env: Env, surveyId: string, uid: string) {
  validateSurveyId(surveyId);

  const accessToken = await getGoogleAccessToken(env);
  const document = await getSurveyDocument(env, surveyId, accessToken);

  if (!document) {
    throw new Error("Survey not found.");
  }

  const current = decodeSurveyDocument(document);

  if (current.surveyorUid !== uid) {
    throw new Error("You cannot submit this survey.");
  }

  if (current.status !== "DRAFT") {
    throw new Error("This survey has already been submitted.");
  }

  const now = new Date().toISOString();

  const response = await fetch(
    `${surveysCollectionUrl(env)}/${encodeURIComponent(surveyId)}` +
      `?updateMask.fieldPaths=status` +
      `&updateMask.fieldPaths=submittedAt` +
      `&updateMask.fieldPaths=updatedAt`,
    {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        fields: {
          status: firestoreString("SUBMITTED"),
          submittedAt: { timestampValue: now },
          updatedAt: { timestampValue: now },
        },
      }),
    },
  );

  if (!response.ok) {
    const error = await response.text();
    console.error("Survey submission failed:", error);
    throw new Error("Unable to submit survey.");
  }

  return {
    surveyId,
    status: "SUBMITTED",
    submittedAt: now,
  };
}

// FETCH SURVEYS BELONGING TO ONE SURVEYOR

export async function getMySurveys(env: Env, uid: string) {
  const accessToken = await getGoogleAccessToken(env);

  // Firestore structured query endpoint
  const url =
    `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}` +
    `/databases/(default)/documents:runQuery`;

  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: "surveys" }],
        where: {
          fieldFilter: {
            field: { fieldPath: "surveyorUid" },
            op: "EQUAL",
            value: firestoreString(uid),
          },
        },
        orderBy: [
          {
            field: { fieldPath: "createdAt" },
            direction: "DESCENDING",
          },
        ],
      },
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    console.error("My surveys fetch failed:", response.status, error);
    throw new Error("Unable to fetch your surveys.");
  }

  const data = (await response.json()) as Array<{
    document?: SurveyFirestoreDocument;
  }>;

  return data
    .filter((item) => item.document)
    .map((item) => {
      const fields = decodeSurveyDocument(item.document!);

      const history = Array.isArray(fields.clarificationHistory)
        ? fields.clarificationHistory
        : [];

      const latest = history.length
        ? (history[history.length - 1] as Record<string, any>)
        : null;

      const status = String(fields.status ?? "");

      const clarificationIsRelevant = [
        "OH_CLARIFICATION_REQUIRED",
        "OH_RESPONSE_SUBMITTED",
        "CEO_CLARIFICATION_REQUIRED",
        "CEO_RESPONSE_SUBMITTED",
      ].includes(status);

      return {
        surveyId: fields.surveyId,
        surveyorName: fields.surveyorName,
        sections: fields.sections,
        totalMonthlyCost: fields.totalMonthlyCost,
        images: fields.images,
        status: fields.status,
        createdAt: fields.createdAt,
        updatedAt: fields.updatedAt,
        submittedAt: fields.submittedAt,

        clarification:
          clarificationIsRelevant && latest
            ? {
                stage: latest.stage,
                remark: latest.remark,
                requestedAt: latest.requestedAt,
                response: latest.response ?? null,
                respondedAt: latest.respondedAt ?? null,
                attachments: latest.attachments ?? [],
              }
            : null,
      };
    });
}

/* ============================================================
   SURVEY APPROVAL WORKFLOW
   ============================================================ */

// Fetch surveys waiting at a particular approval stage.
// No Firestore orderBy is used here, avoiding an additional
// composite index requirement. Results are sorted in JavaScript.

export async function getSurveysByStatus(env: Env, status: string) {
  const accessToken = await getGoogleAccessToken(env);

  const url =
    `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}` +
    `/databases/(default)/documents:runQuery`;

  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: "surveys" }],
        where: {
          fieldFilter: {
            field: { fieldPath: "status" },
            op: "EQUAL",
            value: firestoreString(status),
          },
        },
      },
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    console.error("Approval queue fetch failed:", error);
    throw new Error("Unable to fetch surveys for approval.");
  }

  const data = (await response.json()) as Array<{
    document?: SurveyFirestoreDocument;
  }>;

  const surveys = data
    .filter((item) => item.document)
    .map((item) => decodeSurveyDocument(item.document!));

  surveys.sort((a: any, b: any) =>
    String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? "")),
  );

  return surveys;
}

// Fetch historical decisions by reviewer stage and decision type.
// New records use decisionHistory; legacy records are reconstructed
// from clarificationHistory and the existing stage-specific approval fields.
export async function getSurveysByDecision(
  env: Env,
  stage: "OPERATION_HEAD" | "CEO",
  decision: "APPROVE" | "REJECT",
) {
  const accessToken = await getGoogleAccessToken(env);
  const url =
    `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}` +
    `/databases/(default)/documents:runQuery`;

  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      structuredQuery: { from: [{ collectionId: "surveys" }] },
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    console.error(
      "Historical survey decision fetch failed:",
      response.status,
      error,
    );
    throw new Error("Unable to fetch historical survey decisions.");
  }

  const data = (await response.json()) as Array<{
    document?: SurveyFirestoreDocument;
  }>;
  const surveys = data
    .filter((item) => item.document)
    .map((item) => decodeSurveyDocument(item.document!));

  const matching = surveys.filter((survey: any) => {
    const history = Array.isArray(survey.decisionHistory)
      ? survey.decisionHistory
      : [];
    const hasNewHistory = history.some(
      (entry: any) => entry?.stage === stage && entry?.decision === decision,
    );
    if (hasNewHistory) return true;

    // Backward compatibility for surveys created before decisionHistory existed.
    if (decision === "REJECT") {
      const clarifications = Array.isArray(survey.clarificationHistory)
        ? survey.clarificationHistory
        : [];
      return clarifications.some((entry: any) => entry?.stage === stage);
    }

    return stage === "OPERATION_HEAD"
      ? Boolean(survey.operationHeadReviewedAt)
      : Boolean(survey.ceoReviewedAt) || survey.status === "APPROVED";
  });

  matching.sort((left: any, right: any) => {
    const dateFor = (survey: any) => {
      const history = Array.isArray(survey.decisionHistory)
        ? survey.decisionHistory
        : [];
      const matchingEntry = [...history]
        .reverse()
        .find(
          (entry: any) =>
            entry?.stage === stage && entry?.decision === decision,
        );
      if (matchingEntry?.decidedAt) return matchingEntry.decidedAt;
      if (decision === "REJECT") {
        const oldHistory = Array.isArray(survey.clarificationHistory)
          ? survey.clarificationHistory
          : [];
        const entry = [...oldHistory]
          .reverse()
          .find((item: any) => item?.stage === stage);
        return entry?.requestedAt ?? "";
      }
      return stage === "OPERATION_HEAD"
        ? survey.operationHeadReviewedAt
        : survey.ceoReviewedAt;
    };
    return String(dateFor(right) ?? "").localeCompare(
      String(dateFor(left) ?? ""),
    );
  });

  return matching;
}

// Update survey after Operation Head or CEO decision.

export async function updateSurveyApproval(
  env: Env,
  surveyId: string,
  reviewer: {
    uid: string;
    email?: string;
  },
  stage: "OPERATION_HEAD" | "CEO",
  decision: "APPROVE" | "REJECT",
  remarks: string,
) {
  validateSurveyId(surveyId);

  const accessToken = await getGoogleAccessToken(env);
  const document = await getSurveyDocument(env, surveyId, accessToken);

  if (!document) {
    throw new Error("Survey not found.");
  }

  // Firestore updateTime is required to prevent concurrent decisions
  // from overwriting one another.
  if (!document.updateTime) {
    throw new Error("Survey version information is missing. Please retry.");
  }

  const current = decodeSurveyDocument(document);
  const currentStatus = String(current.status ?? "");

  const allowedStatuses =
    stage === "OPERATION_HEAD"
      ? ["SUBMITTED", "OH_RESPONSE_SUBMITTED"]
      : ["OPERATION_HEAD_APPROVED", "CEO_RESPONSE_SUBMITTED"];

  if (!allowedStatuses.includes(currentStatus)) {
    throw new Error(
      `Survey cannot be reviewed at this stage. Current status: ${currentStatus}`,
    );
  }

  if (decision === "REJECT" && !remarks.trim()) {
    throw new Error("Clarification remarks are required.");
  }

  const now = new Date().toISOString();
  const fields: Record<string, FirestoreValue> = {
    updatedAt: { timestampValue: now },
  };

  const decisionHistory = Array.isArray(current.decisionHistory)
    ? [...current.decisionHistory]
    : [];
  decisionHistory.push({
    stage,
    decision,
    remarks: remarks.trim(),
    reviewerUid: reviewer.uid,
    reviewerEmail: reviewer.email ?? "",
    decidedAt: now,
  });
  fields.decisionHistory = toFirestoreValue(decisionHistory);

  let newStatus: string;

  if (decision === "REJECT") {
    // REJECT means send back to Surveyor for clarification.
    newStatus =
      stage === "OPERATION_HEAD"
        ? "OH_CLARIFICATION_REQUIRED"
        : "CEO_CLARIFICATION_REQUIRED";

    const history = Array.isArray(current.clarificationHistory)
      ? [...current.clarificationHistory]
      : [];

    history.push({
      stage,
      remark: remarks.trim(),
      requestedByUid: reviewer.uid,
      requestedAt: now,
      response: null,
      responseByUid: null,
      respondedAt: null,
      attachments: [],
    });

    fields.clarificationHistory = toFirestoreValue(history);
  } else {
    // APPROVE moves the survey forward to the next approval stage.
    newStatus =
      stage === "OPERATION_HEAD" ? "OPERATION_HEAD_APPROVED" : "APPROVED";

    if (stage === "OPERATION_HEAD") {
      fields.operationHeadRemarks = firestoreString(remarks.trim());
      fields.operationHeadReviewedBy = firestoreString(reviewer.uid);
      fields.operationHeadReviewerEmail = firestoreString(reviewer.email ?? "");
      fields.operationHeadReviewedAt = { timestampValue: now };
    } else {
      fields.ceoRemarks = firestoreString(remarks.trim());
      fields.ceoReviewedBy = firestoreString(reviewer.uid);
      fields.ceoReviewerEmail = firestoreString(reviewer.email ?? "");
      fields.ceoReviewedAt = { timestampValue: now };
    }
  }

  fields.status = firestoreString(newStatus);

  const updateMask = Object.keys(fields)
    .map((key) => `updateMask.fieldPaths=${encodeURIComponent(key)}`)
    .join("&");

  const versionCheck = `&currentDocument.updateTime=${encodeURIComponent(document.updateTime)}`;

  const response = await fetch(
    `${surveysCollectionUrl(env)}/${encodeURIComponent(surveyId)}?${updateMask}${versionCheck}`,
    {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ fields }),
    },
  );

  if (!response.ok) {
    const error = await response.text();
    console.error("Survey approval update failed:", response.status, error);

    if (response.status === 409 || response.status === 412) {
      throw new Error(
        "This survey was updated by another request. Refresh the survey and try again.",
      );
    }

    throw new Error("Unable to update survey approval.");
  }

  return {
    surveyId,
    status: newStatus,
    remarks: remarks.trim(),
    reviewedAt: now,
  };
}

export async function submitSurveyClarificationResponse(
  env: Env,
  surveyId: string,
  uid: string,
  responseText: string,
  attachments: string[] = [],
) {
  validateSurveyId(surveyId);

  const cleanResponse = responseText.trim();

  if (!cleanResponse || cleanResponse.length > 5000) {
    throw new Error(
      "A clarification response of 1 to 5000 characters is required.",
    );
  }

  if (!Array.isArray(attachments) || attachments.length > 10) {
    throw new Error("A maximum of 10 attachments is allowed.");
  }

  if (
    attachments.some(
      (url) =>
        typeof url !== "string" ||
        url.length > 2048 ||
        !url.startsWith("https://"),
    )
  ) {
    throw new Error("Attachments must be valid HTTPS URLs.");
  }

  const accessToken = await getGoogleAccessToken(env);
  const document = await getSurveyDocument(env, surveyId, accessToken);

  if (!document) {
    throw new Error("Survey not found.");
  }

  if (!document.updateTime) {
    throw new Error("Survey version information is missing. Please retry.");
  }

  const current = decodeSurveyDocument(document);

  if (current.surveyorUid !== uid) {
    throw new Error("You cannot respond to this survey.");
  }

  const status = String(current.status ?? "");

  if (
    status !== "OH_CLARIFICATION_REQUIRED" &&
    status !== "CEO_CLARIFICATION_REQUIRED"
  ) {
    throw new Error("This survey has no pending clarification.");
  }

  const history = Array.isArray(current.clarificationHistory)
    ? [...current.clarificationHistory]
    : [];

  const lastIndex = history.length - 1;
  const lastItem = history[lastIndex] as Record<string, unknown> | undefined;

  if (!lastItem || lastItem.response) {
    throw new Error("No unanswered clarification was found.");
  }

  const now = new Date().toISOString();

  history[lastIndex] = {
    ...lastItem,
    response: cleanResponse,
    responseByUid: uid,
    respondedAt: now,
    attachments,
  };

  const newStatus =
    status === "OH_CLARIFICATION_REQUIRED"
      ? "OH_RESPONSE_SUBMITTED"
      : "CEO_RESPONSE_SUBMITTED";

  const fields: Record<string, FirestoreValue> = {
    clarificationHistory: toFirestoreValue(history),
    status: firestoreString(newStatus),
    updatedAt: { timestampValue: now },
  };

  const updateMask = Object.keys(fields)
    .map((key) => `updateMask.fieldPaths=${encodeURIComponent(key)}`)
    .join("&");

  const versionCheck = `&currentDocument.updateTime=${encodeURIComponent(document.updateTime)}`;

  const updateResponse = await fetch(
    `${surveysCollectionUrl(env)}/${encodeURIComponent(surveyId)}?${updateMask}${versionCheck}`,
    {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ fields }),
    },
  );

  if (!updateResponse.ok) {
    const error = await updateResponse.text();
    console.error(
      "Clarification response update failed:",
      updateResponse.status,
      error,
    );

    if (updateResponse.status === 409 || updateResponse.status === 412) {
      throw new Error(
        "This survey was updated by another request. Refresh and try again.",
      );
    }

    throw new Error("Unable to submit clarification response.");
  }

  return {
    surveyId,
    status: newStatus,
    respondedAt: now,
  };
}

/**
 * Verify that a survey belongs to the authenticated Surveyor
 * and is still in DRAFT status before allowing photo uploads.
 */
export async function verifySurveyDraftOwnership(
  env: Env,
  surveyId: string,
  uid: string,
) {
  validateSurveyId(surveyId);

  const accessToken = await getGoogleAccessToken(env);
  const document = await getSurveyDocument(env, surveyId, accessToken);

  if (!document) {
    throw new Error("Survey not found.");
  }

  const current = decodeSurveyDocument(document);

  if (current.surveyorUid !== uid) {
    throw new Error("You cannot upload files to this survey.");
  }

  if (current.status !== "DRAFT") {
    throw new Error("Photos can only be uploaded to draft surveys.");
  }

  return {
    surveyId,
    status: "DRAFT",
    verified: true,
  };
}



export async function getAllSurveysForDashboard(env: Env) {
  const accessToken = await getGoogleAccessToken(env);

  const url =
    `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}` +
    `/databases/(default)/documents:runQuery`;

  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: "surveys" }],
      },
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    console.error("Dashboard surveys fetch failed:", error);
    throw new Error("Unable to fetch dashboard survey statistics.");
  }

  const data = (await response.json()) as Array<{
    document?: SurveyFirestoreDocument;
  }>;

  return data
    .filter((item) => item.document)
    .map((item) => decodeSurveyDocument(item.document!));
}

