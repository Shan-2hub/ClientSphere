export const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4010/api/v1';
export type ApiError = { error?: { code?: string; message?: string; details?: Record<string,string[]> } };
export async function api<T>(path:string, options:RequestInit = {}, signal?:AbortSignal):Promise<T>{
  const headers = new Headers(options.headers);
  if (!(options.body instanceof FormData) && options.body && !headers.has('Content-Type')) headers.set('Content-Type','application/json');
  const currentToken = () => typeof window !== 'undefined' ? sessionStorage.getItem('cs_access') : null;
  if (currentToken()) headers.set('Authorization',`Bearer ${currentToken()}`);
  const request = () => fetch(`${API_URL}${path}`,{...options,headers,signal,cache:'no-store'});
  let response = await request();
  if (response.status===401 && typeof window!=='undefined' && !path.startsWith('/auth/') && !signal?.aborted) {
    const refreshToken=sessionStorage.getItem('cs_refresh');
    if(refreshToken){
      try{
        const refreshed=await fetch(`${API_URL}/auth/refresh`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({refreshToken}),cache:'no-store'});
        if(refreshed.ok){const session=await refreshed.json();saveSession(session);headers.set('Authorization',`Bearer ${session.accessToken}`);response=await request();}
        else throw new Error('Session expired');
      }catch{sessionStorage.removeItem('cs_access');sessionStorage.removeItem('cs_refresh');sessionStorage.removeItem('cs_user');window.location.assign('/login');}
    } else {sessionStorage.removeItem('cs_access');sessionStorage.removeItem('cs_user');window.location.assign('/login');}
  }
  if (response.status===204) return undefined as T;
  const body=await response.json().catch(()=>({}));
  if(!response.ok) throw new Error((body as ApiError).error?.message || (body as {detail?:string}).detail || `Request failed (${response.status})`);
  return body as T;
}
export function saveSession(data:{accessToken:string;refreshToken:string;user:{name:string;email:string;role:string}}){sessionStorage.setItem('cs_access',data.accessToken);sessionStorage.setItem('cs_refresh',data.refreshToken);sessionStorage.setItem('cs_user',JSON.stringify(data.user));}
