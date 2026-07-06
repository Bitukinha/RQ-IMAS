import { neon } from "@neondatabase/serverless";

export const sql = neon(process.env.DATABASE_URL!);

const DEFAULT_EQUIPMENTS: string[] = [
  "El 2",
  "DHZ 1",
  "DHZ 2",
  "DHZ 3",
  "DHZ 4",
  "DHZ 5",
  "IMOTO",
  "Linha 3",
  "T.H. Ferraz",
];

let schemaReady: Promise<void> | undefined;

export function ensureSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = (async () => {
      await sql`
        CREATE TABLE IF NOT EXISTS magnets (
          id uuid PRIMARY KEY,
          name text NOT NULL UNIQUE,
          location text,
          created_at timestamptz NOT NULL DEFAULT now()
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS cleaning_records (
          id uuid PRIMARY KEY,
          date date NOT NULL,
          shift text NOT NULL,
          time text NOT NULL,
          equipment text NOT NULL,
          responsible_cleaning text NOT NULL,
          conformity text NOT NULL,
          responsible_monitoring text NOT NULL,
          note text,
          created_at timestamptz NOT NULL DEFAULT now()
        )
      `;

      const [{ count }] = (await sql`SELECT count(*)::int AS count FROM magnets`) as [
        { count: number },
      ];
      if (count === 0) {
        for (const name of DEFAULT_EQUIPMENTS) {
          await sql`
            INSERT INTO magnets (id, name)
            VALUES (${crypto.randomUUID()}, ${name})
            ON CONFLICT (name) DO NOTHING
          `;
        }
      }
    })();
  }
  return schemaReady;
}
