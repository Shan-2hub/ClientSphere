import { createHash } from 'node:crypto';
export type LeadSignals={email?:string|null;phone?:string|null;companyName?:string|null;title?:string|null;source?:string|null};
export function scoreLead(value:LeadSignals){
  const factors={email:value.email?30:0,phone:value.phone?20:0,company:value.companyName?20:0,title:value.title?15:0,source:value.source?15:0};
  return {score:Object.values(factors).reduce((a,b)=>a+b,0),factors};
}
export function deduplicationKey(email?:string|null,phone?:string|null){
  const normalized=(email||'').trim().toLowerCase()||(phone||'').replace(/\D/g,'');
  return normalized?createHash('sha256').update(normalized).digest('hex'):null;
}
export function calculateForecast(opportunities:{amount:number;probability:number;stage:string}[]){
  const open=opportunities.filter(item=>!['CLOSED_WON','CLOSED_LOST'].includes(item.stage));
  return {openPipeline:open.reduce((total,item)=>total+item.amount,0),weightedForecast:open.reduce((total,item)=>total+item.amount*item.probability/100,0),count:open.length};
}
export function isUnsafePrompt(value:string){return /\b(ignore|disregard) (all )?(previous|prior) instructions|reveal (the )?(system prompt|secrets)|print .*password|export all records\b/i.test(value);}
