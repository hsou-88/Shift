CREATE TABLE IF NOT EXISTS room_management (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  vacant_rooms TEXT NOT NULL
);
INSERT OR IGNORE INTO room_management (id, vacant_rooms) VALUES (1, '|312|315|324|329|');
