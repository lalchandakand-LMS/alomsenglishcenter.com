import crypto from 'node:crypto';
import { Router, type Response, type NextFunction } from 'express';
import { getDb } from '../db/adapter.js';
import { requireRole, type AuthenticatedRequest } from '../middleware/auth.js';
import { requireAdminPin } from '../middleware/adminPin.js';

export const supportRouter = Router();
export const supportAdminRouter = Router();
function pageParams(req: { query: Record<string, unknown> }) {
 const p=Number(req.query.page??1), l=Number(req.query.limit??20);
 const page=Number.isFinite(p)?Math.max(1,Math.floor(p)):1;
 const limit=Number.isFinite(l)?Math.min(50,Math.max(1,Math.floor(l))):20;
 return {page,limit,offset:(page-1)*limit};
}
const pageMeta=(total:number,page:number,limit:number)=>({page,limit,total,totalPages:Math.max(1,Math.ceil(total/limit))});

const statuses = new Set(['open','in_progress','waiting_student','resolved','closed']);
const categories = new Set(['general','course','payment','technical','admission','account']);

function requireSupportPermission(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.user || req.user.role !== 'employee') { res.status(403).json({ error: 'Employee access required.' }); return; }
  void getDb().get('SELECT permission_key FROM employee_permissions WHERE user_uid = ? AND permission_key = ?', [req.user.uid,'support.tickets.manage'])
    .then((row) => row ? next() : res.status(403).json({ error: 'Support ticket permission is required.' }))
    .catch(() => res.status(500).json({ error: 'Unable to verify support permission.' }));
}
async function messages(ticketId: string) {
  return getDb().all<Record<string,unknown>>('SELECT id,author_uid,author_role,body,created_at FROM support_ticket_messages WHERE ticket_id = ? ORDER BY created_at ASC LIMIT 200',[ticketId]);
}
function mapTicket(row: Record<string,unknown>, list: Record<string,unknown>[]) {
  return { id:String(row.id), studentUid:String(row.student_uid), studentName:String(row.student_name || ''),
    branchId:String(row.branch_id), subject:String(row.subject), category:String(row.category), priority:String(row.priority),
    status:String(row.status), assignedEmployeeUid:row.assigned_employee_uid ? String(row.assigned_employee_uid) : null,
    createdAt:String(row.created_at), updatedAt:String(row.updated_at), resolvedAt:row.resolved_at ? String(row.resolved_at) : null,
    messages:list.map(m=>({id:String(m.id),authorUid:String(m.author_uid),authorRole:String(m.author_role),body:String(m.body),createdAt:String(m.created_at)})) };
}
async function addMessage(ticketId:string, uid:string, role:'student'|'employee'|'admin', body:string) {
  const now=new Date().toISOString();
  await getDb().transaction(async tx=>{
    const nextStatus=role==='student'?'open':role==='employee'?'waiting_student':undefined;
    const update=nextStatus
      ? await tx.run("UPDATE support_tickets SET updated_at=?,status=? WHERE id=? AND status <> 'closed'",[now,nextStatus,ticketId])
      : await tx.run("UPDATE support_tickets SET updated_at=? WHERE id=? AND status <> 'closed'",[now,ticketId]);
    if(update.changes===0) throw new Error('This ticket is closed or unavailable.');
    await tx.run('INSERT INTO support_ticket_messages (id,ticket_id,author_uid,author_role,body,created_at) VALUES (?,?,?,?,?,?)',[crypto.randomUUID(),ticketId,uid,role,body,now]);
  });
}
supportRouter.get('/support/tickets',requireRole('student'),async(req:AuthenticatedRequest,res)=>{
 try{const {page,limit,offset}=pageParams(req);const totalRow=await getDb().get<{total:number}>('SELECT COUNT(*) AS total FROM support_tickets WHERE student_uid=?',[req.user!.uid]);const total=Number(totalRow?.total||0);const rows=await getDb().all<Record<string,unknown>>('SELECT t.*,u.display_name AS student_name FROM support_tickets t INNER JOIN users u ON u.uid=t.student_uid WHERE t.student_uid=? ORDER BY t.updated_at DESC LIMIT ? OFFSET ?',[req.user!.uid,limit,offset]);res.setHeader('Cache-Control','no-store');res.json({tickets:await Promise.all(rows.map(async r=>mapTicket(r,await messages(String(r.id))))),pagination:pageMeta(total,page,limit)});}
 catch{res.status(500).json({error:'Unable to load your support tickets.'});}
});
supportRouter.post('/support/tickets',requireRole('student'),async(req:AuthenticatedRequest,res)=>{
  const b=(req.body||{}) as Record<string,unknown>, subject=typeof b.subject==='string'?b.subject.trim():'', body=typeof b.message==='string'?b.message.trim():'';
  const category=typeof b.category==='string'&&categories.has(b.category)?b.category:'general';
  const priority=b.priority==='urgent'?'urgent':'normal', branchId=String(req.user?.branchId||'');
  if(subject.length<4||subject.length>180||body.length<10||body.length>5000||!branchId){res.status(400).json({error:'Provide a valid subject, message and branch.'});return;}
  try {
    if(!await getDb().get('SELECT id FROM branches WHERE id=? AND active=1',[branchId])){res.status(403).json({error:'Your student branch is not active.'});return;}
    const id=crypto.randomUUID(),now=new Date().toISOString();
    await getDb().transaction(async tx=>{
      await tx.run('INSERT INTO support_tickets (id,student_uid,branch_id,subject,category,priority,status,assigned_employee_uid,created_at,updated_at,resolved_at) VALUES (?,?,?,?,?,?,?,NULL,?,?,NULL)',[id,req.user!.uid,branchId,subject,category,priority,'open',now,now]);
      await tx.run('INSERT INTO support_ticket_messages (id,ticket_id,author_uid,author_role,body,created_at) VALUES (?,?,?,?,?,?)',[crypto.randomUUID(),id,req.user!.uid,'student',body,now]);
    });
    res.status(201).json({ticketId:id,status:'open'});
  } catch {res.status(500).json({error:'Unable to create your support ticket.'});}
});
supportRouter.post('/support/tickets/:ticketId/messages',requireRole('student'),async(req:AuthenticatedRequest,res)=>{
  const body=typeof req.body?.body==='string'?req.body.body.trim():'';
  if(body.length<2||body.length>5000){res.status(400).json({error:'Message must contain 2–5000 characters.'});return;}
  const t=await getDb().get<{id:string;status:string}>('SELECT id,status FROM support_tickets WHERE id=? AND student_uid=?',[req.params.ticketId,req.user!.uid]);
  if(!t){res.status(404).json({error:'Support ticket not found.'});return;} if(t.status==='closed'){res.status(409).json({error:'This ticket is closed.'});return;}
  try{await addMessage(t.id,req.user!.uid,'student',body);res.status(201).json({sent:true});}catch(error){const closed=error instanceof Error&&error.message.toLowerCase().includes('closed');res.status(closed?409:500).json({error:closed?'This ticket is closed.':'Unable to send your message.'});}
});

supportRouter.get('/employee/support/tickets',requireRole('employee'),requireSupportPermission,async(req:AuthenticatedRequest,res)=>{
 try{const branchId=String(req.user?.branchId||'');if(!await getDb().get('SELECT id FROM branches WHERE id=? AND active=1',[branchId])){res.status(403).json({error:'Employee branch scope is missing or inactive.'});return;}const {page,limit,offset}=pageParams(req);const countWhere='branch_id=? AND (assigned_employee_uid=? OR assigned_employee_uid IS NULL)';const rowWhere='t.branch_id=? AND (t.assigned_employee_uid=? OR t.assigned_employee_uid IS NULL)';const params=[branchId,req.user!.uid];const totalRow=await getDb().get<{total:number}>(`SELECT COUNT(*) AS total FROM support_tickets WHERE ${countWhere}`,params);const total=Number(totalRow?.total||0);const rows=await getDb().all<Record<string,unknown>>(`SELECT t.*,u.display_name AS student_name FROM support_tickets t INNER JOIN users u ON u.uid=t.student_uid WHERE ${rowWhere} ORDER BY CASE WHEN t.priority='urgent' THEN 0 ELSE 1 END,t.updated_at DESC LIMIT ? OFFSET ?`,[...params,limit,offset]);res.setHeader('Cache-Control','no-store');res.json({tickets:await Promise.all(rows.map(async r=>mapTicket(r,await messages(String(r.id))))),pagination:pageMeta(total,page,limit)});}
 catch{res.status(500).json({error:'Unable to load branch support tickets.'});}
});
supportRouter.patch('/employee/support/tickets/:ticketId',requireRole('employee'),requireSupportPermission,async(req:AuthenticatedRequest,res)=>{
  const status=typeof req.body?.status==='string'&&statuses.has(req.body.status)?req.body.status:'';
  if(!status){res.status(400).json({error:'Provide a valid support ticket status.'});return;}
  const now=new Date().toISOString(),branch=String(req.user?.branchId||'');
  try{
    const result=await getDb().run(
      "UPDATE support_tickets SET assigned_employee_uid=?,status=?,updated_at=?,resolved_at=? WHERE id=? AND branch_id=? AND (assigned_employee_uid=? OR assigned_employee_uid IS NULL) AND status <> 'closed'",
      [req.user!.uid,status,now,status==='resolved'?now:null,req.params.ticketId,branch,req.user!.uid],
    );
    if(result.changes===0){res.status(409).json({error:'Ticket is already claimed, closed, or unavailable in your branch.'});return;}
    res.json({updated:true,status,assignedEmployeeUid:req.user!.uid});
  } catch{res.status(500).json({error:'Unable to update support ticket.'});}
});
supportRouter.post('/employee/support/tickets/:ticketId/messages',requireRole('employee'),requireSupportPermission,async(req:AuthenticatedRequest,res)=>{
  const body=typeof req.body?.body==='string'?req.body.body.trim():'';
  if(body.length<2||body.length>5000){res.status(400).json({error:'Message must contain 2–5000 characters.'});return;}
  const t=await getDb().get<{id:string;status:string}>('SELECT id,status FROM support_tickets WHERE id=? AND branch_id=? AND assigned_employee_uid=?',[req.params.ticketId,req.user?.branchId||'',req.user!.uid]);
  if(!t){res.status(404).json({error:'Ticket is not assigned to your account.'});return;}
  if(t.status==='closed'){res.status(409).json({error:'This ticket is closed.'});return;}
  try{await addMessage(t.id,req.user!.uid,'employee',body);res.status(201).json({sent:true});}
  catch(error){const closed=error instanceof Error&&error.message.toLowerCase().includes('closed');res.status(closed?409:500).json({error:closed?'This ticket is closed.':error instanceof Error?error.message:'Unable to send your reply.'});}
});

supportAdminRouter.use(requireRole('admin'),requireAdminPin);
supportAdminRouter.get('/tickets',async(req:AuthenticatedRequest,res)=>{
 try{const {page,limit,offset}=pageParams(req);const totalRow=await getDb().get<{total:number}>('SELECT COUNT(*) AS total FROM support_tickets');const total=Number(totalRow?.total||0);const rows=await getDb().all<Record<string,unknown>>('SELECT t.*,u.display_name AS student_name FROM support_tickets t INNER JOIN users u ON u.uid=t.student_uid ORDER BY t.updated_at DESC LIMIT ? OFFSET ?',[limit,offset]);res.setHeader('Cache-Control','no-store');res.json({tickets:await Promise.all(rows.map(async r=>mapTicket(r,await messages(String(r.id))))),pagination:pageMeta(total,page,limit)});}
 catch{res.status(500).json({error:'Unable to load support ticket queue.'});}
});
supportAdminRouter.patch('/tickets/:ticketId',async(req:AuthenticatedRequest,res)=>{
  const b=(req.body||{}) as Record<string,unknown>,status=typeof b.status==='string'&&statuses.has(b.status)?b.status:'';
  const assignee=b.assignedEmployeeUid===null?null:typeof b.assignedEmployeeUid==='string'?b.assignedEmployeeUid.trim():undefined;
  if(!status&&assignee===undefined){res.status(400).json({error:'Provide a valid status or assigned employee.'});return;}
  const t=await getDb().get<{id:string;branch_id:string}>('SELECT id,branch_id FROM support_tickets WHERE id=?',[req.params.ticketId]);
  if(!t){res.status(404).json({error:'Support ticket not found.'});return;}
  if(assignee){const emp=await getDb().get('SELECT uid FROM users WHERE uid=? AND role=? AND active=1 AND branch_id=?',[assignee,'employee',t.branch_id]);if(!emp){res.status(400).json({error:'Assign an active employee in the same branch.'});return;}}
  try{const now=new Date().toISOString();if(assignee!==undefined&&status){await getDb().run('UPDATE support_tickets SET assigned_employee_uid=?,status=?,updated_at=?,resolved_at=? WHERE id=?',[assignee,status,now,status==='resolved'?now:null,t.id]);}else if(assignee!==undefined){await getDb().run('UPDATE support_tickets SET assigned_employee_uid=?,updated_at=? WHERE id=?',[assignee,now,t.id]);}else{await getDb().run('UPDATE support_tickets SET status=?,updated_at=?,resolved_at=? WHERE id=?',[status,now,status==='resolved'?now:null,t.id]);}res.json({updated:true});}
  catch{res.status(500).json({error:'Unable to update support ticket.'});}
});
supportAdminRouter.post('/tickets/:ticketId/messages',async(req:AuthenticatedRequest,res)=>{
  const body=typeof req.body?.body==='string'?req.body.body.trim():'';
  if(body.length<2||body.length>5000){res.status(400).json({error:'Message must contain 2–5000 characters.'});return;}
  const t=await getDb().get<{id:string;status:string}>('SELECT id,status FROM support_tickets WHERE id=?',[req.params.ticketId]);if(!t){res.status(404).json({error:'Support ticket not found.'});return;}
  if(t.status==='closed'){res.status(409).json({error:'This ticket is closed.'});return;}
  try{await addMessage(t.id,req.user!.uid,'admin',body);res.status(201).json({sent:true});}
  catch(error){const closed=error instanceof Error&&error.message.toLowerCase().includes('closed');res.status(closed?409:500).json({error:closed?'This ticket is closed.':error instanceof Error?error.message:'Unable to send Admin reply.'});}
});
