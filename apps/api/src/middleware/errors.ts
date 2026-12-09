import type { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
export function notFound(_req: Request, res: Response) { res.status(404).json({ error: { code: 'NOT_FOUND', message: 'The requested resource was not found.' } }); }
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Please check the submitted fields.', details: err.flatten().fieldErrors }, requestId: req.requestId });
  const anyErr = err as { code?: string; message?: string };
  if (anyErr?.code === 'P2002') return res.status(409).json({ error: { code: 'DUPLICATE', message: 'A record with these details already exists.' }, requestId: req.requestId });
  if (anyErr?.code === 'P2025') return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'The requested resource was not found.' }, requestId: req.requestId });
  console.error(JSON.stringify({ requestId: req.requestId, error: anyErr?.message ?? 'Unknown error' }));
  return res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong. Use the request ID when contacting an administrator.' }, requestId: req.requestId });
}
