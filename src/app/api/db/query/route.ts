import { NextResponse } from "next/server";
import { z } from "zod";
import {
  isValidPostgresUri,
  runReadOnlyPostgresQuery,
} from "@/lib/pg-client";

const bodySchema = z.object({
  connectionString: z.string().min(10, "PostgreSQL URI is required."),
  sql: z.string().min(1, "SQL query is required.").max(10000),
});

export async function POST(req: Request) {
  try {
    const json = await req.json();
    const parsed = bodySchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid request." },
        { status: 400 }
      );
    }

    const { connectionString, sql } = parsed.data;
    if (!isValidPostgresUri(connectionString)) {
      return NextResponse.json(
        { error: "Invalid PostgreSQL URI." },
        { status: 400 }
      );
    }

    const result = await runReadOnlyPostgresQuery(connectionString, sql);
    return NextResponse.json(result);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Query execution failed.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
