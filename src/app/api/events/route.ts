import { NextResponse } from "next/server";
import { getUpcomingEvents } from "@/lib/db";

export const dynamic = "force-dynamic";

export function GET() {
  const events = getUpcomingEvents();
  return NextResponse.json(events);
}
