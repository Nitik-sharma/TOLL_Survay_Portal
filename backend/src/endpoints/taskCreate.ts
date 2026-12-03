import type { Context } from "hono";
import { z } from "zod";

export type UserRole = "ADMIN" | "SURVEYOR" | "OPERATION_HEAD" | "CEO";

export interface Env {
  FIREBASE_PROJECT_ID: string;
  CLOUDINARY_CLOUD_NAME: string;
  CLOUDINARY_API_KEY: string;
  CLOUDINARY_API_SECRET: string;
  
}

export interface AuthenticatedUser {
  uid: string;
  email?: string;
  role: UserRole;
}

export type AppContext = Context<{
  Bindings: Env;
  Variables: {
    user: AuthenticatedUser;
  };
}>;

// Temporary demo schema.
// Remove this when we replace the default Task APIs.
export const Task = z.object({
  name: z.string().openapi({ example: "lorem" }),
  slug: z.string(),
  description: z.string().optional(),
  completed: z.boolean().default(false),
  due_date: z.iso.date(),
});
