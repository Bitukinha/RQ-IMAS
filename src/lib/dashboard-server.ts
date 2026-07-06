import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { ensureSchema, sql } from "./db";

export type Shift = "A" | "B" | "C";
export type Conformity = "C" | "NC";

export interface CleaningRecord {
  id: string;
  date: string;
  shift: Shift;
  time: string;
  equipment: string;
  responsibleCleaning: string;
  conformity: Conformity;
  responsibleMonitoring: string;
  note?: string;
}

export interface Magnet {
  id: string;
  name: string;
  location?: string;
  createdAt: string;
}

type RecordRow = {
  id: string;
  date: string;
  shift: Shift;
  time: string;
  equipment: string;
  responsible_cleaning: string;
  conformity: Conformity;
  responsible_monitoring: string;
  note: string | null;
};

type MagnetRow = {
  id: string;
  name: string;
  location: string | null;
  created_at: string;
};

function toRecord(row: RecordRow): CleaningRecord {
  return {
    id: row.id,
    date: row.date,
    shift: row.shift,
    time: row.time,
    equipment: row.equipment,
    responsibleCleaning: row.responsible_cleaning,
    conformity: row.conformity,
    responsibleMonitoring: row.responsible_monitoring,
    note: row.note ?? undefined,
  };
}

function toMagnet(row: MagnetRow): Magnet {
  return {
    id: row.id,
    name: row.name,
    location: row.location ?? undefined,
    createdAt: row.created_at,
  };
}

export const getDashboardData = createServerFn({ method: "GET" }).handler(async () => {
  await ensureSchema();
  const [records, magnets] = await Promise.all([
    sql`
      SELECT id, date::text, shift, time, equipment, responsible_cleaning,
             conformity, responsible_monitoring, note
      FROM cleaning_records
      ORDER BY date DESC, time DESC
    ` as Promise<RecordRow[]>,
    sql`
      SELECT id, name, location, created_at
      FROM magnets
      ORDER BY created_at ASC
    ` as Promise<MagnetRow[]>,
  ]);

  return {
    records: records.map(toRecord),
    magnets: magnets.map(toMagnet),
  };
});

const newRecordSchema = z.object({
  date: z.string(),
  shift: z.enum(["A", "B", "C"]),
  time: z.string(),
  equipment: z.string(),
  responsibleCleaning: z.string(),
  conformity: z.enum(["C", "NC"]),
  responsibleMonitoring: z.string(),
  note: z.string().optional(),
});

export const createCleaningRecord = createServerFn({ method: "POST" })
  .inputValidator(newRecordSchema)
  .handler(async ({ data }) => {
    await ensureSchema();
    const id = crypto.randomUUID();
    await sql`
      INSERT INTO cleaning_records
        (id, date, shift, time, equipment, responsible_cleaning, conformity, responsible_monitoring, note)
      VALUES
        (${id}, ${data.date}, ${data.shift}, ${data.time}, ${data.equipment},
         ${data.responsibleCleaning}, ${data.conformity}, ${data.responsibleMonitoring}, ${data.note ?? null})
    `;
    return { id };
  });

const deleteRecordSchema = z.object({ id: z.string() });

export const deleteCleaningRecord = createServerFn({ method: "POST" })
  .inputValidator(deleteRecordSchema)
  .handler(async ({ data }) => {
    await ensureSchema();
    await sql`DELETE FROM cleaning_records WHERE id = ${data.id}`;
  });

const newMagnetSchema = z.object({
  name: z.string(),
  location: z.string().optional(),
});

export const createMagnet = createServerFn({ method: "POST" })
  .inputValidator(newMagnetSchema)
  .handler(async ({ data }) => {
    await ensureSchema();
    const existing = (await sql`
      SELECT id FROM magnets WHERE lower(name) = lower(${data.name})
    `) as { id: string }[];
    if (existing.length > 0) {
      throw new Error("DUPLICATE_MAGNET");
    }
    const id = crypto.randomUUID();
    await sql`
      INSERT INTO magnets (id, name, location)
      VALUES (${id}, ${data.name}, ${data.location ?? null})
    `;
    return { id };
  });

const deleteMagnetSchema = z.object({ id: z.string() });

export const deleteMagnet = createServerFn({ method: "POST" })
  .inputValidator(deleteMagnetSchema)
  .handler(async ({ data }) => {
    await ensureSchema();
    const [magnet] = (await sql`SELECT name FROM magnets WHERE id = ${data.id}`) as {
      name: string;
    }[];
    if (!magnet) return;
    const [{ count }] = (await sql`
      SELECT count(*)::int AS count FROM cleaning_records WHERE equipment = ${magnet.name}
    `) as { count: number }[];
    if (count > 0) {
      throw new Error("MAGNET_IN_USE");
    }
    await sql`DELETE FROM magnets WHERE id = ${data.id}`;
  });
