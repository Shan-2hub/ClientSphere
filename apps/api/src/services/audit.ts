import { prisma } from '../db';
export async function audit(input: { organizationId: string; userId?: string; action: string; resourceType: string; resourceId?: string; metadata?: unknown; requestId?: string }) {
  await prisma.auditLog.create({ data: { ...input, metadata: input.metadata as object | undefined } });
}
