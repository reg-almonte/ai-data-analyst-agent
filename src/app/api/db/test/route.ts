import { NextResponse } from "next/server";
import { z } from "zod";
import {
  introspectPostgresSchema,
  isValidPostgresUri,
} from "@/lib/pg-client";

const bodySchema = z.object({
  connectionString: z.string().min(10, "PostgreSQL URI is required."),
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

    const { connectionString } = parsed.data;
    if (!isValidPostgresUri(connectionString)) {
      return NextResponse.json(
        {
          error:
            "Invalid PostgreSQL URI. Expected postgres:// or postgresql://.",
        },
        { status: 400 }
      );
    }

    const tables = await introspectPostgresSchema(connectionString);
    return NextResponse.json({ tables });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to connect to PostgreSQL.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
