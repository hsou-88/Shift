export const rooms = Array.from({ length: 32 }, (_, i) => String(301 + i));
export const initialVacancies = ["312", "315", "324", "329"];

// Additive, idempotent initialization. Never changes reservation records.
export async function ensureRoomManagement(db) {
  await db.prepare("CREATE TABLE IF NOT EXISTS room_management (id INTEGER PRIMARY KEY CHECK (id = 1), vacant_rooms TEXT NOT NULL)").run();
  await db.prepare("INSERT OR IGNORE INTO room_management (id, vacant_rooms) VALUES (1, ?)").bind("|312|315|324|329|").run();
}
export async function getVacancies(db) {
  await ensureRoomManagement(db);
  const row = await db.prepare("SELECT vacant_rooms FROM room_management WHERE id = 1").first();
  return row.vacant_rooms.split("|").filter(Boolean);
}
export function assignmentPlan(settings, reservations, vacant, today) {
  const booked = new Set(reservations.map(r => String(r.room)));
  const counts = new Map();
  for (const r of reservations) {
    const key = r.resident_type + ":" + r.booking_date;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  const candidates = { new: [], current: [] };
  const start = settings.start_date > today ? settings.start_date : today;
  const end = settings.end_date;
  for (let time = Date.parse(start + "T00:00:00Z"); time <= Date.parse(end + "T00:00:00Z"); time += 86400000) {
    const date = new Date(time);
    const key = date.toISOString().slice(0, 10);
    for (const type of ["new", "current"]) {
      if (String(settings[type + "_days"]).split(",").includes(String(date.getUTCDay()))) candidates[type].push(key);
    }
  }
  const assignments = [], unassigned = [];
  for (const room of rooms) {
    if (vacant.includes(room) || booked.has(room)) continue;
    const type = settings.new_rooms.includes("|" + room + "|") ? "new" : "current";
    const count = date => counts.get(type + ":" + date) || 0;
    const date = candidates[type].filter(d => count(d) < settings[type + "_capacity"]).sort((a,b) => count(a)-count(b) || a.localeCompare(b))[0];
    if (!date) { unassigned.push(room); continue; }
    counts.set(type + ":" + date, count(date) + 1);
    assignments.push({ room, date, type });
  }
  return { assignments, unassigned };
}
