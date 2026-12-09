import type { Role } from '@prisma/client';
export type AuthUser = { id: string; organizationId: string; role: Role; email: string; name: string };
declare global { namespace Express { interface Request { user?: AuthUser; requestId?: string } } }
