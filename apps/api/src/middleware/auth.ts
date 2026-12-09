import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config';
import { prisma } from '../db';
import type { Role } from '@prisma/client';

type AccessClaims = { sub: string; org: string; role: Role; email: string; name: string; typ: 'access' };
export async function authenticate(req: Request, res: Response, next: NextFunction) {
  const token = req.header('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ error: { code: 'UNAUTHENTICATED', message: 'Sign in is required.' }, requestId: req.requestId });
  let claims: AccessClaims;
  try {
    claims = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessClaims;
    if (claims.typ !== 'access') throw new Error('Wrong token type');
  } catch {
    return res.status(401).json({ error: { code: 'INVALID_SESSION', message: 'Your session is invalid or expired. Sign in again.' }, requestId: req.requestId });
  }
  try {
    const current = await prisma.user.findFirst({ where: { id: claims.sub, organizationId: claims.org, active: true }, select: { id: true, organizationId: true, role: true, email: true, name: true } });
    if (!current) return res.status(401).json({ error: { code: 'INVALID_SESSION', message: 'Your account is inactive or no longer available.' }, requestId: req.requestId });
    req.user = { id: current.id, organizationId: current.organizationId, role: current.role, email: current.email, name: current.name };
    next();
  } catch (error) { next(error); }
}
export function allowRoles(...roles: Role[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Your role cannot perform this action.' }, requestId: req.requestId });
    next();
  };
}
export async function canReadLead(userId: string, role: Role, leadId: string, organizationId: string) {
  const lead = await prisma.lead.findFirst({ where: { id: leadId, organizationId }, select: { ownerId: true, createdById: true } });
  return !!lead && (['ADMIN','SALES_MANAGER','SUPPORT'].includes(role) || lead.ownerId === userId || lead.createdById === userId);
}
