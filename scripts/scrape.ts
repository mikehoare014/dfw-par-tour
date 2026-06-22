/**
 * Scraper for DFW Par Tour
 *
 * Run with: npx tsx scripts/scrape.ts
 *
 * Sources:
 *  1. Tenison Park Events Calendar  — static HTML, paginated by month (cheerio)
 *  2. Tenison Park Tournament Shop  — JS-rendered Ecwid shop (Playwright)
 *  3. The Grint Tour - North Texas   — JS-rendered schedule table (Playwright)
 */

import axios from "axios";
import * as cheerio from "cheerio";
import { chromium } from "playwright";
import { upsertEvent, countEvents } from "../src/lib/db.js";

const BASE_URL = "https://www.tenisonpark.com";
const COURSE_NAME = "Tenison Park";

// ─── helpers ────────────────────────────────────────────────────────────────

// Parses "June 28" or "August 1" (no year) → infers current or next year
function inferEventYear(monthDay: string): Date | null {
  const year = new Date().getFullYear();
  let d = new Date(`${monthDay}, ${year}`);
  if (isNaN(d.getTime())) return null;
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 60);
  if (d < cutoff) d = new Date(`${monthDay}, ${year + 1}`);
  return isNaN(d.getTime()) ? null : d;
}

function parseFormat(text: string): string | null {
  const t = text.toLowerCase();
  if (t.includes("2 person") || t.includes("2-person") || t.includes("2 man") || t.includes("2-man") || t.includes("two-man") || t.includes("two man")) return "2-man";
  if (t.includes("4 person") || t.includes("4-person") || t.includes("4 man") || t.includes("4-man")) return "4-man";
  if (t.includes("qualifier")) return "qualifier";
  if (t.includes("scramble") || t.includes("shamble")) return "scramble";
  if (t.includes("stableford")) return "stableford";
  if (t.includes("stroke play")) return "stroke play";
  if (t.includes("match play")) return "match play";
  return null;
}

// ─── source 1: events calendar (static HTML) ────────────────────────────────

async function getEventLinksForMonth(year: number, month: number): Promise<string[]> {
  const url = `${BASE_URL}/events/events-calendar?month=${month}&year=${year}`;
  const { data } = await axios.get(url, { timeout: 10000 });
  const $ = cheerio.load(data);

  const links: string[] = [];
  $('a[href*="/events/events-calendar/eventdetail/"]').each((_, el) => {
    const href = $(el).attr("href");
    if (href) links.push(`${BASE_URL}${href}`);
  });

  return [...new Set(links)];
}

async function scrapeEventDetail(url: string): Promise<void> {
  const { data } = await axios.get(url, { timeout: 10000 });
  const $ = cheerio.load(data);

  // The page's <h1> is "Events Calendar" (the site section); the event name is in <title>
  const name = $("title").first().text().trim();
  if (!name) {
    console.warn(`  ⚠ Could not parse name from ${url}`);
    return;
  }

  const bodyText = $("body").text();
  const dateMatch = bodyText.match(
    /(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),\s+\w+\s+\d{1,2},\s+\d{4}/i
  );
  if (!dateMatch) {
    console.warn(`  ⚠ Could not parse date from ${url}`);
    return;
  }
  const parsedDate = new Date(dateMatch[0]);
  if (isNaN(parsedDate.getTime())) {
    console.warn(`  ⚠ Invalid date "${dateMatch[0]}" from ${url}`);
    return;
  }

  const priceMatch = bodyText.match(/\$[\d,]+(?:\.\d{2})?(?:\s*\/\s*\w+)?/);
  const price = priceMatch ? priceMatch[0] : null;
  const format = parseFormat(name + " " + bodyText.slice(0, 500));

  let description: string | null = null;
  $("p").each((_, el) => {
    const text = $(el).text().trim();
    if (text.length > 40 && !description) description = text;
  });

  upsertEvent({
    name,
    date: parsedDate.toISOString(),
    format,
    price,
    description,
    sourceUrl: url,
    courseName: COURSE_NAME,
  });
  console.log(`  ✓ ${name} (${parsedDate.toDateString()})`);
}

async function scrapeCalendar(): Promise<void> {
  console.log("\n📅 Scraping Tenison Park events calendar...");

  const now = new Date();

  for (let i = 0; i <= 6; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
    const year = d.getFullYear();
    const month = d.getMonth() + 1;

    console.log(`\n  Month: ${year}-${String(month).padStart(2, "0")}`);

    let links: string[];
    try {
      links = await getEventLinksForMonth(year, month);
    } catch (err) {
      console.warn(`  ⚠ Failed to fetch calendar for ${year}-${month}:`, err);
      continue;
    }

    if (links.length === 0) {
      console.log("  (no events found)");
      continue;
    }

    for (const link of links) {
      try {
        await scrapeEventDetail(link);
      } catch (err) {
        console.warn(`  ⚠ Failed to scrape ${link}:`, err);
      }
    }
  }
}

// ─── source 2: tournament shop (JS-rendered, needs Playwright) ───────────────

async function scrapeShop(): Promise<void> {
  console.log("\n🛒 Scraping Tenison Park tournament shop...");

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  try {
    await page.goto(`${BASE_URL}/shop/Tournament-Sign-Up-c163183583`, {
      waitUntil: "networkidle",
      timeout: 30000,
    });
    await page.waitForTimeout(2000);

    const products = await page.$$eval(
      ".grid-product",
      (els) =>
        els.map((el) => ({
          name: el.querySelector(".grid-product__title-inner")?.textContent?.trim() ?? null,
          price: el.querySelector(".grid-product__price-value")?.textContent?.trim() ?? null,
          description: null, // shop listing doesn't include description; detail page does
          href: el.querySelector("a")?.getAttribute("href") ?? null,
        }))
    );

    console.log(`  Found ${products.length} product(s)`);

    for (const product of products) {
      if (!product.name || !product.href) continue;

      const sourceUrl = product.href.startsWith("http")
        ? product.href
        : `${BASE_URL}${product.href}`;

      const combinedText = `${product.name} ${product.description ?? ""}`;
      const dateMatch = combinedText.match(
        /(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2}(?:,?\s+\d{4})?/i
      );
      const date = dateMatch ? new Date(dateMatch[0]) : new Date("2099-01-01");

      upsertEvent({
        name: product.name,
        date: date.toISOString(),
        format: parseFormat(combinedText),
        price: product.price,
        description: product.description,
        sourceUrl,
        courseName: COURSE_NAME,
      });
      console.log(`  ✓ ${product.name}`);
    }
  } finally {
    await browser.close();
  }
}

// ─── source 3: The Grint Tour – North Texas 2026 (JS-rendered table) ─────────

const GRINT_URL = "https://thegrinttour.com/tours/NorthTexas2026";

function parseGrintDate(text: string): Date | null {
  // "Dec 6th, 2025" → strip ordinal → "Dec 6, 2025"
  const cleaned = text.replace(/(\d+)(st|nd|rd|th)/i, "$1");
  const d = new Date(cleaned);
  return isNaN(d.getTime()) ? null : d;
}

function parseCourseFromGrint(raw: string): string {
  if (!raw || raw === "To be determined") return "TBD";
  // "Fort Worth | Meadowbrook Golf Course" → "Meadowbrook Golf Course"
  const parts = raw.split("|");
  return parts[parts.length - 1].trim();
}

async function scrapeGrint(): Promise<void> {
  console.log("\n⛳ Scraping The Grint Tour - North Texas 2026...");

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  try {
    await page.goto(GRINT_URL, { waitUntil: "networkidle", timeout: 30000 });
    await page.waitForTimeout(2000);

    // Dismiss cookie banner if present
    const agreeBtn = page.getByRole("button", { name: "Agree" });
    if (await agreeBtn.isVisible()) {
      await agreeBtn.click();
      await page.waitForTimeout(1000);
    }

    const rows = await page.$$eval("tbody tr", (trs) =>
      trs
        .map((tr) => {
          const tds = Array.from(tr.querySelectorAll("td"));
          if (tds.length < 4) return null;

          const status = (tds[0] as HTMLElement).innerText.trim();
          const dateText = tds[1].querySelector("p")?.textContent?.trim() ?? "";
          const namePara = tds[3].querySelector(".Body-2");
          const name = namePara?.textContent?.trim() ?? "";
          // Location is the next sibling <p> after the name paragraph
          const locationRaw = (namePara?.nextElementSibling as HTMLElement | null)?.textContent?.trim() ?? "";

          if (!name || !dateText) return null;
          return { status, dateText, name, locationRaw };
        })
        .filter((r): r is { status: string; dateText: string; name: string; locationRaw: string } => r !== null)
    );

    console.log(`  Found ${rows.length} row(s)`);

    const now = new Date();
    let upserted = 0;

    for (const row of rows) {
      if (row.status.startsWith("SEE RESULTS")) continue;

      const parsedDate = parseGrintDate(row.dateText);
      if (!parsedDate || parsedDate < now) continue;

      const courseName = parseCourseFromGrint(row.locationRaw);
      const slug = row.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      const sourceUrl = `${GRINT_URL}#${slug}`;

      upsertEvent({
        name: row.name,
        date: parsedDate.toISOString(),
        format: parseFormat(row.name),
        price: null,
        description: null,
        sourceUrl,
        courseName,
      });

      console.log(`  ✓ ${row.name} (${parsedDate.toDateString()}) @ ${courseName}`);
      upserted++;
    }

    console.log(`  Upserted ${upserted} upcoming Grint event(s)`);
  } finally {
    await browser.close();
  }
}

// ─── source 4: Indian Creek Golf Club (static HTML, scramble events only) ────

const INDIAN_CREEK_URL = "https://www.indiancreekgolfclub.com/Calendar/UpcomingEvents";
const INDIAN_CREEK_COURSE = "Indian Creek Golf Club";

async function scrapeIndianCreek(): Promise<void> {
  console.log("\n🏌️  Scraping Indian Creek Golf Club (scrambles only)...");

  const { data } = await axios.get(INDIAN_CREEK_URL, { timeout: 15000 });
  const $ = cheerio.load(data);
  let upserted = 0;

  $("h4").each((_, el) => {
    const name = $(el).text().trim();
    const nameLower = name.toLowerCase();

    // Only 2-person and 4-person scrambles
    const isScramble = nameLower.includes("scramble");
    const is2or4 =
      nameLower.includes("2-person") || nameLower.includes("2 person") ||
      nameLower.includes("4-person") || nameLower.includes("4 person");
    if (!isScramble || !is2or4) return;

    const card = $(el).parent();

    // Date: h6 text looks like "Sunday, June 28" — strip weekday, infer year
    const h6Raw = card.find("h6").text().replace(/[^\w,\s]/g, "").trim();
    const monthDay = h6Raw.replace(/^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),\s*/i, "");
    const parsedDate = inferEventYear(monthDay);
    if (!parsedDate) {
      console.warn(`  ⚠ Could not parse date "${h6Raw}" for "${name}"`);
      return;
    }

    const description = card.find("p").first().text().trim();
    const priceMatch = description.match(/\$[\d,]+(?:\/\w+)?/);
    const price = priceMatch ? priceMatch[0] : null;

    // Use the "Details & Signup" registration link as sourceUrl; fall back to slug
    const signupLink = card.find("a").filter((_, a) =>
      $(a).text().trim().toLowerCase().includes("signup") ||
      $(a).text().trim().toLowerCase().includes("sign up") ||
      ($(a).attr("href") ?? "").includes("gallusgolf")
    ).first().attr("href");
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const sourceUrl = signupLink ?? `${INDIAN_CREEK_URL}#${slug}`;

    upsertEvent({
      name,
      date: parsedDate.toISOString(),
      format: parseFormat(name),
      price,
      description: description.slice(0, 300),
      sourceUrl,
      courseName: INDIAN_CREEK_COURSE,
    });
    console.log(`  ✓ ${name} (${parsedDate.toDateString()})`);
    upserted++;
  });

  console.log(`  Upserted ${upserted} Indian Creek scramble event(s)`);
}

// ─── source 5: DFW 2-Man Challenge Series (static HTML) ──────────────────────

const TWO_MAN_URL = "https://www.twomantour.com/dfw-2-man-series-2026-1";
const TWO_MAN_BASE = "https://www.twomantour.com";

async function scrapeTwoManTour(): Promise<void> {
  console.log("\n🤝 Scraping DFW 2-Man Challenge Series...");

  const { data } = await axios.get(TWO_MAN_URL, { timeout: 15000 });
  const $ = cheerio.load(data);
  let upserted = 0;

  $("li").each((_, el) => {
    // Only upcoming events have a "Register" link
    const registerLink = $(el).find("a").filter((__, a) =>
      $(a).text().toLowerCase().includes("register")
    ).first();
    if (!registerLink.length) return;

    const name = $(el).find("h2").text().trim();
    if (!name) return;

    // First <p> is "August 1-2 | Firewheel Golf Park"
    const firstPara = $(el).find("p").first().text().trim();
    const [dateRange, courseRaw] = firstPara.split("|").map((s) => s.trim());
    if (!dateRange) return;

    // "August 1-2" → take the start date "August 1"
    const startDay = dateRange.replace(/-\d+$/, "").trim();
    const parsedDate = inferEventYear(startDay);
    if (!parsedDate) {
      console.warn(`  ⚠ Could not parse date "${dateRange}" for "${name}"`);
      return;
    }

    const courseName = courseRaw || "TBD";
    const href = registerLink.attr("href") ?? "";
    const sourceUrl = href.startsWith("http") ? href : `${TWO_MAN_BASE}${href}`;

    // Prize pool is in the description, not a per-player entry fee
    const description = $(el).find("p").map((__, p) => $(p).text().trim()).get()
      .filter((t) => t && !t.includes("|")).join(" ").slice(0, 300);

    upsertEvent({
      name,
      date: parsedDate.toISOString(),
      format: "2-man",
      price: null,
      description,
      sourceUrl,
      courseName,
    });
    console.log(`  ✓ ${name} (${parsedDate.toDateString()}) @ ${courseName}`);
    upserted++;
  });

  console.log(`  Upserted ${upserted} 2-Man Tour event(s)`);
}

// ─── source 6: Dallas Amateur Championship (static HTML) ─────────────────────

const IAG_URL = "https://www.iamagolfer.com/events/dallasamateurchampionship";
const CEDAR_CREST = "Cedar Crest Golf Course";
const TRINITY_FOREST = "Trinity Forest Golf Club";

async function scrapeDallasAmateur(): Promise<void> {
  console.log("\n🏆 Scraping Dallas Amateur Championship...");

  const { data } = await axios.get(IAG_URL, { timeout: 15000 });
  const $ = cheerio.load(data);
  let upserted = 0;

  // Qualifier rows from the embedded table
  $("article table tbody tr").each((_, tr) => {
    const tds = $(tr).find("td");
    const dateText = $(tds[0]).text().trim();
    const name = $(tds[1]).text().trim();
    if (!dateText || !name) return;

    const parsedDate = new Date(dateText);
    if (isNaN(parsedDate.getTime())) return;

    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    upsertEvent({
      name,
      date: parsedDate.toISOString(),
      format: "qualifier",
      price: "$150",
      description: "18-hole stroke play qualifying round at Cedar Crest Golf Course",
      sourceUrl: `${IAG_URL}#${slug}`,
      courseName: CEDAR_CREST,
    });
    console.log(`  ✓ ${name} (${parsedDate.toDateString()})`);
    upserted++;
  });

  // Main championship event (July 24 start — Men's Open)
  upsertEvent({
    name: "2026 Dallas Amateur Championship",
    date: new Date("July 24, 2026").toISOString(),
    format: "stroke play",
    price: "$335 / $295",
    description: "54-hole stroke play (Men's Open, Jul 24–26); 36-hole stroke play for Senior/Net/Women's divisions (Jul 26–27). At Trinity Forest Golf Club.",
    sourceUrl: `${IAG_URL}#championship`,
    courseName: TRINITY_FOREST,
  });
  console.log(`  ✓ 2026 Dallas Amateur Championship (Fri Jul 24 2026)`);
  upserted++;

  console.log(`  Upserted ${upserted} Dallas Amateur event(s)`);
}

// ─── main ────────────────────────────────────────────────────────────────────

async function main() {
  console.log("🏌️  DFW Par Tour scraper starting...");

  await scrapeCalendar();
  await scrapeShop();
  await scrapeGrint();
  await scrapeIndianCreek();
  await scrapeTwoManTour();
  await scrapeDallasAmateur();

  const total = countEvents();
  console.log(`\n✅ Done. Total events in database: ${total}`);
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
