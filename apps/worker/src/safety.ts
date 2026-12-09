export const allowedActions = new Set(['CREATE_TASK','UPDATE_LEAD_STATUS','CREATE_ACTIVITY']);
export function validateAction(type:string,payload:Record<string,unknown>){
  if(!allowedActions.has(type))return {valid:false,reason:'Action is not allowlisted'};
  if(type==='CREATE_TASK' && (typeof payload.title!=='string'||payload.title.trim().length<2))return {valid:false,reason:'Task title is required'};
  if(type==='UPDATE_LEAD_STATUS' && !['NEW','CONTACTED','QUALIFIED','UNQUALIFIED','CONVERTED'].includes(String(payload.status)))return {valid:false,reason:'Lead status is invalid'};
  return {valid:true};
}
