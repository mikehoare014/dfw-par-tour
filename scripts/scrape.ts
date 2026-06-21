/**
 * Scraper for DFW Par Tour
 *
 * Run with: npx tsx scripts/scrape.ts
 *
 * Two sources from Tenison Park:
 *  1. Events Calendar  — static HTML, paginated by month, scraped with cheerio
 *  2. Tournament Shop  — JS-rendered, scraped with Playwright (headless Chrome)
 */

import axios from "axios";
import * as cheerio from "cheerio";
import { chromium } from "playwright";
import { upsertEvent, countEvents } from "../src/lib/db.js";

const BASE_URL = "https://www.tenisonpark.com";
const COURSE_NAME = "Tenison Park";

// ─── helpers ────────────────────────────────────────────────────────────────

function parseFormat(text: string): string | null {
  const t = text.toLowerCase();
  if (t.includes("2 person") || t.includes("2-person") || t.includes("2 man") || t.includes("2-man")) return "2-man";
  if (t.includes("4 person") || t.includes("4-person") || t.includes("4 man") || t.includes("4-man")) return "4-man";
  if (t.includes("qualifier")) return "qualifier";
  if (t.includes("scramble")) return "scramble";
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

// ─── main ────────────────────────────────────────────────────────────────────

async function main() {
  console.log("🏌️  DFW Par Tour scraper starting...");

  await scrapeCalendar();
  await scrapeShop();

  const total = countEvents();
  console.log(`\n✅ Done. Total events in database: ${total}`);
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
