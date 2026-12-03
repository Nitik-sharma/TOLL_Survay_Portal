import type { Next } from "hono";
import type { AppContext, UserRole } from "../types";

export function requireRole(...allowedRoles: UserRole[]) {
  return async (c: AppContext, next: Next) => {
    const user = c.get("user");

    if (!user) {
      return c.json(
        {
          success: false,
          message: "Authentication required",
        },
        401,
      );
    }

    if (!allowedRoles.includes(user.role)) {
      return c.json(
        {
          success: false,
          message: "You are not authorized to access this resource",
        },
        403,
      );
    }

    await next();
  };
}
