import { LLMResponse } from "./types";

export async function insertUser(
  db: D1Database,
  id: string,
  email: string,
  passwordHash: string
): Promise<void> {
  await db
    .prepare("INSERT INTO users (id, email, password_hash) VALUES (?, ?, ?)")
    .bind(id, email, passwordHash)
    .run();
}

export async function getUserByEmail(
  db: D1Database,
  email: string
): Promise<{ id: string; email: string; password_hash: string } | null> {
  return await db
    .prepare("SELECT id, email, password_hash FROM users WHERE email = ?")
    .bind(email)
    .first();
}

export async function insertGlucoseLog(
  db: D1Database,
  id: string,
  userId: string,
  value: number,
  loggedAt: string
): Promise<void> {
  await db
    .prepare(
      "INSERT INTO glucose_logs (id, user_id, value, logged_at) VALUES (?, ?, ?, ?)"
    )
    .bind(id, userId, value, loggedAt)
    .run();
}

export async function insertInsulinLog(
  db: D1Database,
  id: string,
  userId: string,
  units: number,
  type: string | null,
  loggedAt: string
): Promise<void> {
  await db
    .prepare(
      "INSERT INTO insulin_logs (id, user_id, units, type, logged_at) VALUES (?, ?, ?, ?, ?)"
    )
    .bind(id, userId, units, type, loggedAt)
    .run();
}

export async function insertMealLog(
  db: D1Database,
  id: string,
  userId: string,
  description: string,
  carbs: number | null,
  loggedAt: string
): Promise<void> {
  await db
    .prepare(
      "INSERT INTO meal_logs (id, user_id, description, carbs, logged_at) VALUES (?, ?, ?, ?, ?)"
    )
    .bind(id, userId, description, carbs, loggedAt)
    .run();
}

export async function saveLogs(
  db: D1Database,
  userId: string,
  data: LLMResponse["data"]
): Promise<void> {
  if (!data) return;
  const now = new Date().toISOString();

  if (data.glucose) {
    await insertGlucoseLog(
      db,
      crypto.randomUUID(),
      userId,
      data.glucose.value,
      data.glucose.logged_at || now
    );
  }
  if (data.insulin) {
    await insertInsulinLog(
      db,
      crypto.randomUUID(),
      userId,
      data.insulin.units,
      data.insulin.type || null,
      data.insulin.logged_at || now
    );
  }
  if (data.meal) {
    await insertMealLog(
      db,
      crypto.randomUUID(),
      userId,
      data.meal.description,
      data.meal.carbs || null,
      data.meal.logged_at || now
    );
  }
}

export async function getRecentLogs(
  db: D1Database,
  userId: string,
  days: number = 7
): Promise<string> {
  const since = new Date(
    Date.now() - days * 24 * 60 * 60 * 1000
  ).toISOString();

  const glucose = await db
    .prepare(
      "SELECT value, logged_at FROM glucose_logs WHERE user_id = ? AND logged_at > ? ORDER BY logged_at DESC LIMIT 20"
    )
    .bind(userId, since)
    .all();

  const insulin = await db
    .prepare(
      "SELECT units, type, logged_at FROM insulin_logs WHERE user_id = ? AND logged_at > ? ORDER BY logged_at DESC LIMIT 20"
    )
    .bind(userId, since)
    .all();

  const meals = await db
    .prepare(
      "SELECT description, carbs, logged_at FROM meal_logs WHERE user_id = ? AND logged_at > ? ORDER BY logged_at DESC LIMIT 20"
    )
    .bind(userId, since)
    .all();

  return JSON.stringify({
    glucose_readings: glucose.results,
    insulin_doses: insulin.results,
    meals: meals.results,
  });
}

export async function deleteLastLog(
  db: D1Database,
  userId: string
): Promise<string> {
  const tables = ["glucose_logs", "insulin_logs", "meal_logs"];
  let latest: { table: string; id: string; created_at: string } | null = null;

  for (const table of tables) {
    const row = await db
      .prepare(
        `SELECT id, created_at FROM ${table} WHERE user_id = ? ORDER BY created_at DESC LIMIT 1`
      )
      .bind(userId)
      .first<{ id: string; created_at: string }>();
    if (row && (!latest || row.created_at > latest.created_at)) {
      latest = { table, ...row };
    }
  }

  if (!latest) return "No logs found to delete.";

  await db
    .prepare(`DELETE FROM ${latest.table} WHERE id = ?`)
    .bind(latest.id)
    .run();

  return `Deleted most recent entry from ${latest.table}.`;
}

export async function saveChatMessage(
  db: D1Database,
  userId: string,
  role: "user" | "assistant",
  content: string
): Promise<void> {
  await db
    .prepare(
      "INSERT INTO chat_messages (id, user_id, role, content) VALUES (?, ?, ?, ?)"
    )
    .bind(crypto.randomUUID(), userId, role, content)
    .run();
}

export async function getRecentMessages(
  db: D1Database,
  userId: string,
  limit: number = 20
): Promise<{ role: string; content: string }[]> {
  const result = await db
    .prepare(
      "SELECT role, content FROM chat_messages WHERE user_id = ? ORDER BY created_at DESC LIMIT ?"
    )
    .bind(userId, limit)
    .all<{ role: string; content: string }>();
  return result.results.reverse();
}
