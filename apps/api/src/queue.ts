import { Queue } from 'bullmq';
import IORedis from 'ioredis';
const connection = new IORedis(process.env.REDIS_URL || 'redis://localhost:6379', { maxRetriesPerRequest: null });
export const automationQueue = new Queue('clientsphere-automation', { connection, prefix: 'clientsphere' });
export { connection };
