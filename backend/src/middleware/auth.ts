import { createRemoteJWKSet, jwtVerify } from "jose";
import type { Next } from "hono";
import type { AppContext, UserRole } from "../types";
import {
  getFirestoreUser,
  getFirebaseAuthAccount,
} from "../services/firebaseAdmin";

const firebaseJwks = createRemoteJWKSet(
  new URL(
    "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com",
  ),
);

const allowedRoles: UserRole[] = ["ADMIN", "SURVEYOR", "OPERATION_HEAD", "CEO"];

export async function authMiddleware(c: AppContext, next: Next) {
  // Step 1: Extract Authorization header
  const authorization = c.req.header("Authorization");

  if (!authorization?.startsWith("Bearer ")) {
    return c.json(
      {
        success: false,
        message: "Authentication token required",
      },
      401,
    );
  }

  const token = authorization.slice(7).trim();

  if (!token) {
    return c.json(
      {
        success: false,
        message: "Authentication token required",
      },
      401,
    );
  }

  // Step 2: Verify Firebase ID token
  let uid: string;
  let email: string | undefined;

  try {
    const { payload } = await jwtVerify(token, firebaseJwks, {
      issuer: `https://securetoken.google.com/${c.env.FIREBASE_PROJECT_ID}`,
      audience: c.env.FIREBASE_PROJECT_ID,
      algorithms: ["RS256"],
    });

    if (!payload.sub || payload.sub.length > 128) {
      return c.json(
        {
          success: false,
          message: "Invalid user identity",
        },
        401,
      );
    }

    uid = payload.sub;

    email =
      typeof payload.email === "string" ? payload.email.trim() : undefined;
  } catch {
    return c.json(
      {
        success: false,
        message: "Invalid or expired authentication token",
      },
      401,
    );
  }

  // Step 3: Fetch employee profile from Firestore
  let employee;

  try {
    employee = await getFirestoreUser(c.env, uid);
  } catch {
    // Do not expose internal errors or credentials
    console.error("Employee verification failed");

    return c.json(
      {
        success: false,
        message: "Unable to verify employee account",
      },
      503,
    );
  }

  // Step 4: Verify employee exists
  if (!employee) {
    return c.json(
      {
        success: false,
        message: "Employee account not found",
      },
      403,
    );
  }

  // Step 5: Verify account is active
  if (employee.isActive !== true) {
    return c.json(
      {
        success: false,
        message: "Your account is inactive",
      },
      403,
    );
  }

  // Step 6: Validate employee role
  if (!allowedRoles.includes(employee.role as UserRole)) {
    return c.json(
      {
        success: false,
        message: "Invalid employee role",
      },
      403,
    );
  }

  // Step 7: Attach verified employee to request
  c.set("user", {
    uid,
    email: employee.email.trim() || email,
    role: employee.role as UserRole,
  });

  await next();
}
