import { hasAdminSession } from "../../../src/admin-session.js";
import { getVacancies, assignmentPlan } from "../../../src/room-management.js";
const json = (body, status = 200) => Response.json(body, {status, headers:{"Cache-Control":"no-store"}});
async function snapshot(db) {
  const vacant = await getVacancies(db);
  const settings = await db.prepare("SELECT * FROM settings WHERE id = 1").first();
  if (!settings) throw Error("Missing booking settings");
  const {results: reservations} = await db.prepare("SELECT room, resident_type, booking_date FROM reservations").all();
  const today = new Date(Date.now() + 9*3600000).toISOString().slice(0,10);
  return {settings, vacant, plan: assignmentPlan(settings, reservations, vacant, today)};
}
export async function onRequestGet({request,env}) {
  if (!(await hasAdminSession(request,env.ADMIN_KEY))) return json({error:"Administrator sign-in is required."},401);
  try { return json((await snapshot(env.DB)).plan); } catch (_) { return json({error:"Unable to preview assignments."},500); }
}
export async function onRequestPost({request,env}) {
  if (!(await hasAdminSession(request,env.ADMIN_KEY))) return json({error:"Administrator sign-in is required."},401);
  let body;
  try { body = await request.json(); } catch (_) { return json({error:"Invalid assignment request."},400); }
  try {
    const {settings, vacant, plan} = await snapshot(env.DB);
    if (JSON.stringify(body?.assignments) !== JSON.stringify(plan.assignments) || JSON.stringify(body?.unassigned) !== JSON.stringify(plan.unassigned)) return json({error:"Bookings or settings changed. Preview again."},409);
    if (!plan.assignments.length) return json({added:[],unassigned:plan.unassigned});
    const sql = `INSERT INTO reservations (room, resident_name, resident_type, booking_date, cancellation_token_hash)
      SELECT ?1, '', ?2, ?3, NULL FROM settings s
      JOIN room_management m ON m.id = 1
      WHERE s.id = 1 AND s.start_date = ?4 AND s.end_date = ?5 AND s.new_rooms = ?6
      AND s.new_days = ?7 AND s.current_days = ?8 AND s.new_capacity = ?9 AND s.current_capacity = ?10
      AND m.vacant_rooms = ?11 AND instr(m.vacant_rooms, '|' || ?1 || '|') = 0
      AND ?3 >= date('now','+9 hours') AND ?3 BETWEEN s.start_date AND s.end_date
      AND ?2 = CASE WHEN instr(s.new_rooms, '|' || ?1 || '|') > 0 THEN 'new' ELSE 'current' END
      AND instr(',' || CASE WHEN ?2 = 'new' THEN s.new_days ELSE s.current_days END || ',', ',' || strftime('%w',?3) || ',') > 0
      AND NOT EXISTS (SELECT 1 FROM reservations WHERE room = ?1)
      AND (SELECT COUNT(*) FROM reservations WHERE resident_type = ?2 AND booking_date = ?3) < CASE WHEN ?2 = 'new' THEN s.new_capacity ELSE s.current_capacity END`;
    const statements = plan.assignments.map(a => env.DB.prepare(sql).bind(a.room,a.type,a.date,settings.start_date,settings.end_date,settings.new_rooms,settings.new_days,settings.current_days,settings.new_capacity,settings.current_capacity,"|" + vacant.join("|") + "|"));
    const results = await env.DB.batch(statements);
    const added = plan.assignments.filter((a,i) => results[i].meta.changes === 1);
    const skipped = plan.assignments.filter((a,i) => results[i].meta.changes !== 1).map(a=>a.room);
    return json({added,unassigned:[...plan.unassigned,...skipped]});
  } catch (_) { return json({error:"Unable to apply assignments. Refresh the preview before retrying."},500); }
}
