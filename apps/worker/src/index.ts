import 'dotenv/config';
import { Worker, Job, Queue } from 'bullmq';
import { createHash } from 'node:crypto';
import IORedis from 'ioredis';
import { Prisma, PrismaClient } from '@prisma/client';
import { validateAction } from './safety';
const connection=new IORedis(process.env.REDIS_URL||'redis://localhost:6379',{maxRetriesPerRequest:null});
const prisma=new PrismaClient();
type Payload={executionId:string};
const queue=new Queue('clientsphere-automation',{connection,prefix:'clientsphere'});
async function processJob(job:Job<Payload>){
 const execution=await prisma.automationExecution.findUnique({where:{id:job.data.executionId},include:{rule:true}});
 if(!execution||execution.status==='SUCCEEDED')return {skipped:true};
 const rule=execution.rule;
 await prisma.automationExecution.update({where:{id:execution.id},data:{status:'RUNNING',attempt:{increment:1}}});
 try{
  const conditions=rule.conditions as Record<string,unknown>;
  if(conditions.leadStatus && rule.trigger!=='TASK_OVERDUE'){const lead=await prisma.lead.findFirst({where:{id:execution.recordId,organizationId:rule.organizationId},select:{status:true}});if(!lead||lead.status!==conditions.leadStatus){await prisma.automationExecution.update({where:{id:execution.id},data:{status:'SKIPPED',output:{reason:'Rule conditions were not met'} as unknown as Prisma.InputJsonValue,finishedAt:new Date()}});return {skipped:true,reason:'conditions_not_met'};}}
  if(rule.trigger==='TASK_OVERDUE'){const task=await prisma.task.findFirst({where:{id:execution.recordId,organizationId:rule.organizationId,status:{in:['OPEN','IN_PROGRESS']},dueAt:{lt:new Date()}},select:{id:true,status:true}});if(!task || (conditions.taskStatus && task.status!==conditions.taskStatus)){await prisma.automationExecution.update({where:{id:execution.id},data:{status:'SKIPPED',output:{reason:'Task is no longer overdue or conditions did not match'} as unknown as Prisma.InputJsonValue,finishedAt:new Date()}});return {skipped:true,reason:'task_not_overdue'};}}
  const actions=rule.actions as {type:string;payload:Record<string,unknown>}[];
  const results=[];
  for(const action of actions){
   const validation=validateAction(action.type,action.payload);if(!validation.valid)throw new Error(validation.reason);
   if(action.type==='CREATE_TASK'){
    const title=String(action.payload.title||'Follow-up');
    const task=await prisma.task.upsert({where:{automationExecutionId:execution.id},create:{organizationId:rule.organizationId,createdById:(await prisma.user.findFirstOrThrow({where:{organizationId:rule.organizationId,role:'ADMIN'}})).id,title,description:String(action.payload.description||''),dueAt:action.payload.dueAt?new Date(String(action.payload.dueAt)):undefined,automationExecutionId:execution.id},update:{}});results.push({type:action.type,id:task.id});
   } else if(action.type==='UPDATE_LEAD_STATUS'){
    const lead=await prisma.lead.findFirst({where:{id:execution.recordId,organizationId:rule.organizationId}});if(!lead)throw new Error('Lead is unavailable in this organization');
    const next=String(action.payload.status);if(!['NEW','CONTACTED','QUALIFIED','UNQUALIFIED','CONVERTED'].includes(next))throw new Error('Invalid lead status');
    const updated=await prisma.lead.update({where:{id:lead.id},data:{status:next as any}});results.push({type:action.type,id:updated.id,status:updated.status});
   } else if(action.type==='CREATE_ACTIVITY'){
    const admin=await prisma.user.findFirstOrThrow({where:{organizationId:rule.organizationId,role:'ADMIN'}});
    const activity=await prisma.activity.upsert({where:{automationExecutionId:execution.id},create:{organizationId:rule.organizationId,userId:admin.id,type:'NOTE',subject:String(action.payload.subject||'Automation executed'),body:String(action.payload.body||'Created by an approved automation rule'),leadId:await prisma.lead.findFirst({where:{id:execution.recordId,organizationId:rule.organizationId},select:{id:true}}).then(x=>x?.id),automationExecutionId:execution.id},update:{}});results.push({type:action.type,id:activity.id});
   } else throw new Error('Action is not allowlisted');
  }
  await prisma.automationExecution.update({where:{id:execution.id},data:{status:'SUCCEEDED',output:results as unknown as Prisma.InputJsonValue,finishedAt:new Date()}});return {results};
 }catch(error){await prisma.automationExecution.update({where:{id:execution.id},data:{status:'FAILED',error:'Automation action failed; inspect sanitized worker logs.',finishedAt:new Date()}});throw error;}
}
async function enqueueOverdueTasks(){
 const now=new Date();
 const rules=await prisma.automationRule.findMany({where:{trigger:'TASK_OVERDUE',status:'ACTIVE'}});
 for(const rule of rules){
  const tasks=await prisma.task.findMany({where:{organizationId:rule.organizationId,status:{in:['OPEN','IN_PROGRESS']},dueAt:{lt:now}},select:{id:true},take:200});
  for(const task of tasks){
   const idempotencyKey=createHash('sha256').update(`${rule.id}:${task.id}:TASK_OVERDUE`).digest('hex');
   const execution=await prisma.automationExecution.upsert({where:{idempotencyKey},create:{ruleId:rule.id,recordId:task.id,idempotencyKey,input:{trigger:'TASK_OVERDUE'} as unknown as Prisma.InputJsonValue,runAt:now},update:{}});
   if(execution.status==='QUEUED')await queue.add('execute',{executionId:execution.id},{jobId:execution.id,attempts:3,backoff:{type:'exponential',delay:1000},removeOnComplete:500,removeOnFail:1000});
  }
 }
}
const worker=new Worker<Payload>('clientsphere-automation',processJob,{connection,prefix:'clientsphere',concurrency:5,limiter:{max:30,duration:60000}});
void enqueueOverdueTasks().catch(error=>console.error(JSON.stringify({event:'overdue_scan.failed',message:error.message})));
const overdueTimer=setInterval(()=>void enqueueOverdueTasks().catch(error=>console.error(JSON.stringify({event:'overdue_scan.failed',message:error.message}))),60000);
overdueTimer.unref();
worker.on('completed',job=>console.log(JSON.stringify({event:'automation.completed',jobId:job.id})));
worker.on('failed',(job,err)=>console.error(JSON.stringify({event:'automation.failed',jobId:job?.id,message:err.message})));
console.log('ClientSphere automation worker ready');
async function shutdown(){clearInterval(overdueTimer);await worker.close();await queue.close();await connection.quit();await prisma.$disconnect();process.exit(0);}
process.on('SIGTERM',()=>void shutdown());process.on('SIGINT',()=>void shutdown());
