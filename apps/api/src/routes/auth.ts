import { Router } from 'express';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import jwt, { SignOptions } from 'jsonwebtoken';
import { createHmac, randomBytes } from 'node:crypto';
import { prisma } from '../db';
import { env } from '../config';
import { authenticate } from '../middleware/auth';
import { audit } from '../services/audit';

export const authRouter = Router();
const signupSchema = z.object({ name: z.string().trim().min(2).max(100), email: z.string().trim().email().max(254), password: z.string().min(12).max(128), organizationName: z.string().trim().min(2).max(120) });
const signinSchema = z.object({ email: z.string().email(), password: z.string().min(1).max(128) });
const hash = (value: string) => createHmac('sha256', env.JWT_REFRESH_SECRET).update(value).digest('hex');
function slugify(value: string) { return value.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60); }
async function session(user: {id:string; organizationId:string; role:any; email:string; name:string}) {
  const accessToken = jwt.sign({ sub:user.id, org:user.organizationId, role:user.role, email:user.email, name:user.name, typ:'access' }, env.JWT_ACCESS_SECRET, { expiresIn: (process.env.ACCESS_TOKEN_TTL || '15m') as SignOptions['expiresIn'] });
  const refreshToken = randomBytes(48).toString('base64url');
  const days = Number(process.env.REFRESH_TOKEN_DAYS || 14);
  await prisma.refreshToken.create({ data: { userId:user.id, tokenHash:hash(refreshToken), expiresAt:new Date(Date.now()+days*86400000) } });
  return { accessToken, refreshToken, user:{id:user.id,name:user.name,email:user.email,role:user.role,organizationId:user.organizationId} };
}
authRouter.post('/signup', async (req,res,next) => {
  try {
    const input = signupSchema.parse(req.body); const email=input.email.toLowerCase();
    const domain = slugify(input.organizationName) || 'organization';
    const slug = `${domain}-${randomBytes(4).toString('hex')}`;
    const passwordHash = await bcrypt.hash(input.password, 12);
    const result = await prisma.$transaction(async tx => {
      const org = await tx.organization.create({ data:{name:input.organizationName,slug} });
      const user = await tx.user.create({ data:{organizationId:org.id,name:input.name,email,passwordHash,role:'ADMIN'} });
      await tx.pipeline.create({ data:{organizationId:org.id,name:'Sales pipeline',isDefault:true,stages:['PROSPECTING','QUALIFICATION','PROPOSAL','NEGOTIATION','CLOSED_WON','CLOSED_LOST']} });
      return { org, user };
    });
    const tokens = await session(result.user);
    await audit({organizationId:result.org.id,userId:result.user.id,action:'AUTH_SIGNUP',resourceType:'USER',resourceId:result.user.id,requestId:req.requestId});
    res.status(201).json(tokens);
  } catch(e) { next(e); }
});

authRouter.post('/accept-invite', async (req,res,next) => {
  try {
    const input=z.object({token:z.string().min(32).max(200),name:z.string().trim().min(2).max(100),password:z.string().min(12).max(128)}).parse(req.body);
    const invitation=await prisma.invitation.findUnique({where:{tokenHash:hash(input.token)},include:{organization:true}});
    if(!invitation||invitation.acceptedAt||invitation.expiresAt<new Date())return res.status(400).json({error:{code:'INVITATION_INVALID',message:'Invitation is invalid or expired. Ask your administrator for a new invitation.'}});
    const passwordHash=await bcrypt.hash(input.password,12);
    const user=await prisma.$transaction(async tx=>{
      const created=await tx.user.create({data:{organizationId:invitation.organizationId,name:input.name,email:invitation.email,passwordHash,role:invitation.role}});
      await tx.invitation.update({where:{id:invitation.id},data:{acceptedAt:new Date()}});
      return created;
    });
    res.status(201).json(await session(user));
  } catch(e) { next(e); }
});

authRouter.post('/signin', async (req,res,next) => {
  try {
    const input=signinSchema.parse(req.body); const user=await prisma.user.findFirst({where:{email:input.email.toLowerCase(),active:true}});
    if (!user || !(await bcrypt.compare(input.password,user.passwordHash))) return res.status(401).json({error:{code:'INVALID_CREDENTIALS',message:'Email or password is incorrect.'},requestId:req.requestId});
    res.json(await session(user));
  } catch(e) { next(e); }
});
authRouter.post('/refresh', async (req,res,next) => {
  try {
    const token=z.string().min(32).parse(req.body.refreshToken); const record=await prisma.refreshToken.findUnique({where:{tokenHash:hash(token)},include:{user:true}});
    if (!record || record.revokedAt || record.expiresAt < new Date() || !record.user.active) return res.status(401).json({error:{code:'INVALID_REFRESH',message:'Refresh token is invalid or expired.'}});
    const rotated=await prisma.refreshToken.updateMany({where:{id:record.id,revokedAt:null,expiresAt:{gt:new Date()}},data:{revokedAt:new Date()}});
    if(rotated.count!==1)return res.status(401).json({error:{code:'INVALID_REFRESH',message:'Refresh token has already been used or expired.'}});
    res.json(await session(record.user));
  } catch(e) { next(e); }
});
authRouter.post('/signout', authenticate, async (req,res,next) => {
  try { const token=req.body.refreshToken; if (typeof token==='string') await prisma.refreshToken.updateMany({where:{userId:req.user!.id,tokenHash:hash(token),revokedAt:null},data:{revokedAt:new Date()}}); res.status(204).end(); }
  catch(e){next(e);}
});
authRouter.get('/me', authenticate, async (req,res) => { res.json({user:req.user}); });
