import { Router } from 'express';
import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import { prisma } from '../db';
import { authenticate, allowRoles } from '../middleware/auth';
import { audit } from '../services/audit';

export const agentRouter=Router();
agentRouter.use(authenticate);
const runSchema=z.object({goal:z.string().trim().min(5).max(1000),tool:z.enum(['count_open_opportunities','summarize_leads','propose_followup_task']),recordId:z.string().optional(),taskTitle:z.string().min(2).max(180).optional(),taskDescription:z.string().max(2000).optional()});
agentRouter.post('/runs',async(req,res,next)=>{try{
 const input=runSchema.parse(req.body);const org=req.user!.organizationId;const user=req.user!;const correlationId=randomUUID();
 const checkpoint:any={goal:input.goal,tool:input.tool,steps:[],iteration:0,approvalRequired:false};
 checkpoint.steps.push({node:'classify_intent',status:'completed',result:{intent:input.tool}});
 checkpoint.steps.push({node:'authorize_tool',status:'completed',result:{allowed:true,scope:'organization_and_role'}});
 let output:any;
 if(input.tool==='count_open_opportunities'){
  const where:any={organizationId:org,stage:{notIn:['CLOSED_WON','CLOSED_LOST']}};if(!['ADMIN','SALES_MANAGER'].includes(user.role))where.OR=[{ownerId:user.id},{members:{some:{userId:user.id}}}];
  const records=await prisma.opportunity.findMany({where,select:{id:true,amount:true,probability:true,stage:true}});output={count:records.length,totalAmount:records.reduce((n,r)=>n+Number(r.amount),0),weightedForecast:records.reduce((n,r)=>n+Number(r.amount)*r.probability/100,0),sourceIds:records.map(r=>r.id)};
 }else if(input.tool==='summarize_leads'){
  const where:any={organizationId:org};if(!['ADMIN','SALES_MANAGER','SUPPORT'].includes(user.role))where.OR=[{ownerId:user.id},{createdById:user.id}];const records=await prisma.lead.findMany({where,take:50,select:{id:true,status:true,score:true,source:true}});output={count:records.length,byStatus:records.reduce((a,r)=>({...a,[r.status]:(a[r.status]||0)+1}),{} as Record<string,number>),averageScore:records.length?Math.round(records.reduce((n,r)=>n+r.score,0)/records.length):0,sourceIds:records.map(r=>r.id)};
 }else{
  if(!input.recordId)return res.status(400).json({error:{code:'RECORD_REQUIRED',message:'A lead ID is required to propose a follow-up.'}});
  const lead=await prisma.lead.findFirst({where:{id:input.recordId,organizationId:org,OR:['ADMIN','SALES_MANAGER','SUPPORT'].includes(user.role)?undefined:[{ownerId:user.id},{createdById:user.id}]},select:{id:true,firstName:true,lastName:true,status:true}});
  if(!lead)return res.status(404).json({error:{code:'NOT_FOUND',message:'Lead is not available within your authorized scope.'}});
  const idempotencyKey=`agent:${user.id}:${lead.id}:${input.taskTitle||'follow-up'}`;
  const approval=await prisma.approval.upsert({where:{organizationId_idempotencyKey:{organizationId:org,idempotencyKey}},create:{organizationId:org,proposedById:user.id,actionType:'CREATE_TASK',payload:{title:input.taskTitle||`Follow up with ${lead.firstName} ${lead.lastName}`,description:input.taskDescription||input.goal,leadId:lead.id},idempotencyKey},update:{}});
  checkpoint.approvalRequired=true;output={approvalId:approval.id,status:approval.status,proposedAction:approval.payload,sourceIds:[lead.id]};
 }
 checkpoint.steps.push({node:'authorized_retrieval_or_tool',status:'completed',result:output});
 checkpoint.steps.push({node:input.tool==='propose_followup_task'?'human_approval':'finalize',status:input.tool==='propose_followup_task'?'awaiting_approval':'completed'});
 const run=await prisma.agentRun.create({data:{organizationId:org,userId:user.id,state:input.tool,currentNode:input.tool==='propose_followup_task'?'human_approval':'completed',iteration:1,status:input.tool==='propose_followup_task'?'AWAITING_APPROVAL':'COMPLETED',checkpoint,correlationId}});
 await audit({organizationId:org,userId:user.id,action:'AGENT_RUN_COMPLETED',resourceType:'AGENT_RUN',resourceId:run.id,metadata:{tool:input.tool,approvalRequired:checkpoint.approvalRequired},requestId:req.requestId});
 res.status(201).json({runId:run.id,status:run.status,checkpoint,output,correlationId});
 }catch(e){next(e);}});
agentRouter.get('/runs',async(req,res,next)=>{try{res.json(await prisma.agentRun.findMany({where:{organizationId:req.user!.organizationId,userId:req.user!.id},orderBy:{createdAt:'desc'},take:30}));}catch(e){next(e);}});
agentRouter.get('/tools',(_req,res)=>res.json({version:'clientsphere-tools-v1',tools:[{name:'count_open_opportunities',kind:'read-only',description:'Count authorized active opportunities and compute the weighted amount.',input:{type:'object',required:[],properties:{}},scopes:['opportunities:read']},{name:'summarize_leads',kind:'read-only',description:'Summarize authorized lead status and average score.',input:{type:'object',required:[],properties:{}},scopes:['leads:read']},{name:'propose_followup_task',kind:'write-proposal',description:'Propose a follow-up task for an authorized lead; it is not executed until a manager approves it.',input:{type:'object',required:['recordId'],properties:{recordId:{type:'string'},taskTitle:{type:'string'},taskDescription:{type:'string'}}},scopes:['leads:read','tasks:propose'],approvalRequired:true}]}));
