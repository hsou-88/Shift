import { hasAdminSession } from "../../../src/admin-session.js";
import { rooms, getVacancies } from "../../../src/room-management.js";

export async function onRequestPut({request, env}) {
  if (!(await hasAdminSession(request, env.ADMIN_KEY))) return Response.json({error:"Administrator sign-in is required."},{status:401});
  let body;
  try { body = await request.json(); } catch (_) { return Response.json({error:"Invalid room settings."},{status:400}); }
  const vacant = body?.vacantRooms;
  if (!Array.isArray(vacant) || new Set(vacant).size !== vacant.length || !vacant.every(r => rooms.includes(r))) return Response.json({error:"Select valid rooms 301–332."},{status:400});
  try {
    await getVacancies(env.DB);
    await env.DB.prepare("UPDATE room_management SET vacant_rooms = ? WHERE id = 1").bind("|" + vacant.slice().sort().join("|") + "|").run();
    return Response.json({ok:true},{headers:{"Cache-Control":"no-store"}});
  } catch (_) { return Response.json({error:"Unable to save room settings."},{status:500}); }
}
