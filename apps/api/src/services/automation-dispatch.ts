import { createHash } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '../db';
import { automationQueue } from '../queue';

export async function dispatchAutomations(input: { organizationId: string; trigger: string; recordId: string; payload: Record<string, unknown> }) {
  const rules = await prisma.automationRule.findMany({ where: { organizationId: input.organizationId, trigger: input.trigger, status: 'ACTIVE' } });
  const queued: string[] = [];
  for (const rule of rules) {
    const conditions = rule.conditions as Record<string, unknown>;
    const mismatch = Object.entries(conditions).some(([key, value]) => value !== undefined && input.payload[key] !== value);
    if (mismatch) continue;
    const idempotencyKey = createHash('sha256').update(`${rule.id}:${input.recordId}:${input.trigger}`).digest('hex');
    const execution = await prisma.automationExecution.upsert({
      where: { idempotencyKey },
      create: { ruleId: rule.id, recordId: input.recordId, idempotencyKey, input: input.payload as unknown as Prisma.InputJsonValue, runAt: new Date(Date.now() + rule.delayMinutes * 60000) },
      update: {}
    });
    if (execution.status === 'QUEUED') {
      await automationQueue.add('execute', { executionId: execution.id }, { jobId: execution.id, delay: Math.max(0, rule.delayMinutes * 60000), attempts: 3, backoff: { type: 'exponential', delay: 1000 }, removeOnComplete: 500, removeOnFail: 1000 });
      queued.push(execution.id);
    }
  }
  return queued;
}
