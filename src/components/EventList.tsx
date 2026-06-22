"use client";

import { useState } from "react";
import type { Event } from "@/lib/db";
import EventCard from "./EventCard";

// Maps DB format values → pill label. Formats not listed here (e.g. "scramble")
// have no specific pill and only appear under "All".
const FORMAT_PILL_MAP: Record<string, string> = {
  "4-man": "4-Man",
  "2-man": "2-Man",
  qualifier: "Qualifier",
  "stroke play": "Individual",
  "match play": "Individual",
  stableford: "Individual",
};

const ALL_PILLS = ["4-Man", "2-Man", "Qualifier", "Individual"];

function monthLabel(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export default function EventList({ events }: { events: Event[] }) {
  const [active, setActive] = useState<string>("All");

  // Null-format events (e.g. championships, playoffs) count as "Individual"
  const getEventPill = (e: Event): string | null =>
    e.format ? (FORMAT_PILL_MAP[e.format] ?? null) : "Individual";

  const presentFormats = new Set(events.map(getEventPill).filter(Boolean));
  const visiblePills = ["All", ...ALL_PILLS.filter((p) => presentFormats.has(p))];

  const filtered =
    active === "All"
      ? events
      : events.filter((e) => getEventPill(e) === active);

  // Group by month, preserving date order
  const byMonth = new Map<string, Event[]>();
  for (const event of filtered) {
    const label = monthLabel(event.date);
    if (!byMonth.has(label)) byMonth.set(label, []);
    byMonth.get(label)!.push(event);
  }

  return (
    <div>
      {/* Filter pills */}
      <div className="flex flex-wrap gap-2 mb-8">
        {visiblePills.map((pill) => (
          <button
            key={pill}
            onClick={() => setActive(pill)}
            className={`px-4 py-1.5 rounded-full text-sm font-medium border transition-colors cursor-pointer ${
              active === pill
                ? "bg-green-900 text-white border-green-900"
                : "bg-white text-gray-600 border-gray-300 hover:border-green-800 hover:text-green-900"
            }`}
          >
            {pill}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="text-center py-20 text-stone-400">
          No events match this filter.
        </div>
      ) : (
        Array.from(byMonth.entries()).map(([month, monthEvents]) => (
          <div key={month} className="mb-10">
            <h2 className="text-xs font-bold tracking-widest uppercase text-green-900 mb-4 pb-2 border-b-2 border-green-900">
              {month}
            </h2>
            <div className="flex flex-col gap-3">
              {monthEvents.map((event) => (
                <EventCard key={event.id} event={event} />
              ))}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
