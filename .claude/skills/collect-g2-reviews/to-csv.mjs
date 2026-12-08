#!/usr/bin/env node
// node .claude/skills/collect-g2-reviews/to-csv.mjs <page.json>... --out <file.csv>
//        [--since YYYY-MM-DD] [--exclude <ids.txt>]
//
// Turns the JSON that extract.js leaves in a G2 reviews page (one file per
// page, saved from get_page_text) into one CSV for `npm run collect -- <csv>
// --source g2`: one row per review, with columns the CSV connector finds on
// its own (id, date, customer, url, title) and one column per G2 question.
//
// - Refuses a review whose hash doesn't match: its text changed between the
//   page and the file, and excerpts must match G2 exactly.
// - --since drops reviews published before that date.
// - --exclude names a file of source_external_ids already in the account, one
//   per line. A review is skipped when its "G2 review <id>" is listed, or a
//   hand-logged "G2 review · <reviewer> · <date>" is.
import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';

const { values: args, positionals: files } = parseArgs({
  allowPositionals: true,
  options: { out: { type: 'string' }, since: { type: 'string' }, exclude: { type: 'string' } },
});
if (files.length === 0 || !args.out) {
  console.error('usage: to-csv.mjs <page.json>... --out <file.csv> [--since YYYY-MM-DD] [--exclude ids.txt]');
  process.exit(2);
}

// Same hash as extract.js.
const fnv = (s) => {
  let h = 0x811c9dc5;
  for (const ch of s) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16);
};
const hashOf = (r) => fnv(JSON.stringify([r.id, r.date, r.title, r.reviewer, r.role, r.company_size, r.review_source, r.answers]));

const excluded = new Set(
  args.exclude
    ? readFileSync(args.exclude, 'utf8')
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
    : [],
);
const externalId = (r) => `G2 review ${r.id}`;
const isExcluded = (r) => excluded.has(externalId(r)) || excluded.has(`G2 review · ${r.reviewer} · ${r.date}`);

const seen = new Set();
const reviews = [];
const skipped = { duplicate: 0, before_since: 0, excluded: 0 };
let mismatched = 0;
for (const file of files) {
  const page = JSON.parse(readFileSync(file, 'utf8'));
  if (page.blocked) throw new Error(`${file}: the page was a captcha or bot wall, not reviews`);
  for (const r of page.reviews) {
    if (hashOf(r) !== r.h) {
      console.error(`✗ ${file}: review ${r.id} (${r.reviewer}) doesn't match its hash; copy it from the page again`);
      mismatched++;
      continue;
    }
    if (seen.has(r.id)) {
      skipped.duplicate++;
      continue;
    }
    seen.add(r.id);
    if (args.since && r.date && r.date < args.since) {
      skipped.before_since++;
      continue;
    }
    if (isExcluded(r)) {
      skipped.excluded++;
      continue;
    }
    reviews.push(r);
  }
}
if (mismatched > 0) {
  console.error(`${mismatched} reviews didn't match their hash; nothing written.`);
  process.exit(1);
}

// Questions in the order they first appear; most products ask the same three.
const questions = [];
for (const r of reviews) for (const [q] of r.answers) if (!questions.includes(q)) questions.push(q);

const header = ['id', 'date', 'customer', 'url', 'title', 'rating', 'reviewer', 'role', 'company_size', 'review_source', ...questions];
const rows = reviews.map((r) => {
  const answers = Object.fromEntries(r.answers);
  const who = [r.role, r.company_size].filter(Boolean).join(', ');
  return [
    externalId(r),
    r.date,
    who ? `${r.reviewer} (${who})` : r.reviewer,
    `https://www.g2.com/survey_responses/${r.slug}`,
    r.title,
    r.rating,
    r.reviewer,
    r.role,
    r.company_size,
    r.review_source,
    ...questions.map((q) => answers[q] ?? ''),
  ];
});
const field = (value) => {
  const s = String(value ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
writeFileSync(args.out, [header, ...rows].map((row) => row.map(field).join(',')).join('\n') + '\n');
console.log(
  `Wrote ${rows.length} reviews to ${args.out}` +
    ` (skipped ${skipped.excluded} already collected, ${skipped.before_since} before ${args.since ?? '—'}, ${skipped.duplicate} repeated across pages).`,
);
