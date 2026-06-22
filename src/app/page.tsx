import { getUpcomingEvents, type Event } from "@/lib/db";
import EventList from "@/components/EventList";

export const dynamic = "force-dynamic";

export default function Home() {
  // node:sqlite returns objects with non-plain prototypes; JSON round-trip makes them
  // safe to pass across the server→client boundary that Next.js enforces.
  const events: Event[] = JSON.parse(JSON.stringify(getUpcomingEvents()));

  return (
    <div className="min-h-screen bg-stone-100">
      {/* Hero */}
      <header className="bg-green-900 text-white">
        <div className="max-w-4xl mx-auto px-6 py-16">
          <p className="text-yellow-400 text-xs font-bold tracking-widest uppercase mb-4">
            Dallas · Fort Worth
          </p>
          <h1 className="text-4xl font-bold leading-tight tracking-tight mb-4">
            Every competitive golf tournament<br className="hidden sm:block" /> in the Metroplex.
          </h1>
          <p className="text-green-200 text-base max-w-xl leading-relaxed">
            Qualifiers, scrambles, 2-man events, 4-man events, amateur championships — all in one place.
            No more checking a dozen course websites to find out what&apos;s happening this weekend.
          </p>
          <div className="mt-6 flex items-center gap-3">
            <span className="bg-green-800 text-green-200 text-sm font-medium px-3 py-1 rounded-full">
              {events.length} upcoming event{events.length !== 1 ? "s" : ""}
            </span>
            <span className="text-green-500 text-sm">Updated automatically</span>
          </div>
        </div>
      </header>

      {/* Event list */}
      <main className="max-w-4xl mx-auto px-6 py-10">
        {events.length === 0 ? (
          <div className="text-center py-20">
            <p className="text-stone-500 text-lg">No upcoming events found.</p>
            <p className="text-stone-400 text-sm mt-2">
              Run{" "}
              <code className="font-mono bg-stone-200 px-1.5 py-0.5 rounded text-xs">
                npx tsx scripts/scrape.ts
              </code>{" "}
              to populate the database.
            </p>
          </div>
        ) : (
          <EventList events={events} />
        )}
      </main>

      <footer className="max-w-4xl mx-auto px-6 py-8 text-center text-xs text-stone-400">
        Data sourced from course and tour websites · Always verify details directly with the organizer
      </footer>
    </div>
  );
}
