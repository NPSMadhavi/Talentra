import type { Admin, Tenant, User } from "@verity/db";

declare global {
  namespace Express {
    interface Request {
      user?: User;
      sessionId?: string;
      /** File downloads only: the user signed in on the other portal in the same browser, if any. */
      altUser?: User;
      tenant?: Tenant;
      staff?: Admin;
    }
  }
}

export {};
