import { Router } from 'express';
import { z } from 'zod';
import { timingSafeEqual } from 'node:crypto';
import { deduplicationKey } from '../services/crm-math';
import { prisma } from '../db';
import { authenticate, allowRoles } from '../middleware/auth';
import { env } from '../config';
import { audit } from '../services/audit';

export const integrationRouter=Router();
integrationRouter.get('/',authenticate,async(req,res,next)=>{try{res.json(await prisma.integration.findMany({where:{organizationId:req.user!.organizationId},orderBy:{provider:'asc'}}));}catch(e){next(e);}});
integrationRouter.post('/:provider/sandbox-action',authenticate,allowRoles('ADMIN','SALES_MANAGER','SUPPORT'),async(req,res,next)=>{try{const provider=z.enum(['EMAIL_SANDBOX','CALENDAR_SANDBOX','TELEPHONY_SANDBOX']).parse(req.params.provider);const data=z.object({action:z.string().min(2).max(60),target:z.string().max(254).optional(),consent:BooleanSchema}).parse(req.body);if(!data.consent)return res.status(400).json({error:{code:'CONSENT_REQUIRED',message:'Explicit consent is required before simulating an external action.'}});const integration=await prisma.integration.upsert({where:{organizationId_provider:{organizationId:req.user!.organizationId,provider}},create:{organizationId:req.user!.organizationId,provider,status:'SANDBOX',consentRequired:true,lastEventAt:new Date()},update:{lastEventAt:new Date()}});await audit({organizationId:req.user!.organizationId,userId:req.user!.id,action:'SANDBOX_INTEGRATION_ACTION',resourceType:'INTEGRATION',resourceId:integration.id,metadata:{provider,action:data.action}});res.json({status:'SANDBOX_RECORDED',provider,action:data.action,message:'Sandbox event recorded. No external email, meeting or call was placed.'});}catch(e){next(e);}});
const BooleanSchema=z.boolean();
export const publicWebhookRouter=Router();
publicWebhookRouter.post('/lead-capture/:slug',async(req,res,next)=>{try{
 const secret=req.header('x-webhook-secret')||'';const expected=env.INTEGRATION_WEBHOOK_SECRET;const a=Buffer.from(secret);const b=Buffer.from(expected);if(a.length!==b.length||!timingSafeEqual(a,b))return res.status(401).json({error:{code:'INVALID_SIGNATURE',message:'Webhook authentication failed.'}});
 const input=z.object({eventId:z.string().min(8).max(160),name:z.string().min(2).max(160),email:z.string().email().optional(),phone:z.string().max(40).optional(),company:z.string().max(160).optional(),consent:z.literal(true)}).refine(v=>Boolean(v.email||v.phone),'Email or phone is required').parse(req.body);
 const org=await prisma.organization.findUnique({where:{slug:req.params.slug}});if(!org)return res.status(404).json({error:{code:'ORG_NOT_FOUND',message:'Organization was not found.'}});
 const existingEvent=await prisma.webhookEvent.findUnique({where:{organizationId_eventKey:{organizationId:org.id,eventKey:input.eventId}}});if(existingEvent)return res.status(200).json({eventId:existingEvent.id,status:'DUPLICATE_IGNORED'});const event=await prisma.webhookEvent.create({data:{organizationId:org.id,eventKey:input.eventId,source:'external-lead-capture',payload:input}});
 const [firstName,...rest]=input.name.trim().split(/\s+/);const key=deduplicationKey(input.email,input.phone);const currentLead=await prisma.lead.findFirst({where:{organizationId:org.id,dedupeKey:key}});const admin=await prisma.user.findFirstOrThrow({where:{organizationId:org.id,role:'ADMIN'}});const lead=currentLead||await prisma.lead.create({data:{organizationId:org.id,createdById:admin.id,ownerId:admin.id,firstName,lastName:rest.join(' ')||firstName,email:input.email,phone:input.phone,companyName:input.company,source:'External web form',consent:true,dedupeKey:key}});
 res.status(202).json({eventId:event.id,leadId:lead.id,status:'ACCEPTED'});
 }catch(e){next(e);}});
