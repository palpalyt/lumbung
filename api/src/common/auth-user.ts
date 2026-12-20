// The logged-in user as the guards attach it to every request. businessId always comes from
// here (loaded from the database), never from the request body or query, so a client can't
// ask for another business's data by sending a different id.
import { Role } from '@prisma/client';

export interface AuthUser {
  id: string;
  businessId: string;
  name: string;
  email: string;
  role: Role;
}

declare module 'express' {
  interface Request {
    user?: AuthUser;
  }
}
