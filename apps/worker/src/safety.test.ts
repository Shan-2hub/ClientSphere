import { describe,expect,it } from 'vitest';
import { validateAction } from './safety';
describe('automation action boundary',()=>{
 it('accepts an allowlisted task with a valid title',()=>expect(validateAction('CREATE_TASK',{title:'Follow up'}).valid).toBe(true));
 it('rejects unbounded tools and malformed action payloads',()=>{expect(validateAction('EXECUTE_SQL',{query:'select 1'}).valid).toBe(false);expect(validateAction('CREATE_TASK',{}).valid).toBe(false);});
 it('validates CRM state transitions',()=>expect(validateAction('UPDATE_LEAD_STATUS',{status:'NOT_A_STATUS'}).valid).toBe(false));
});
