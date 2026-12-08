// Run in a G2 reviews page (g2.com/products/<slug>/reviews?order=most_recent&page=N)
// with Claude in Chrome's javascript_tool. It reads every review on the page,
// then replaces the page with the result as JSON in a <pre>, so get_page_text
// can return all of it (javascript_tool's own output is cut off at a few
// thousand characters). Reload the page before reading it again.
//
// Each review's text is read from the DOM, not the JSON-LD: the DOM keeps the
// three questions apart, and holds the full answer even while "Show More" is
// collapsed (it is only CSS). G2 plants hidden `.spht` spans ("Review collected
// by and hosted on G2.com.") inside answers; they are removed.
//
// `h` is an FNV-1a hash of the review's fields; to-csv.mjs recomputes it and
// refuses a review whose text changed on its way to disk.
(() => {
  const fnv = (s) => {
    let h = 0x811c9dc5;
    for (const ch of s) {
      h ^= ch.codePointAt(0);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(16);
  };
  const BLOCK = 'p,div,li,br,ul,ol';
  const clean = (el) => {
    const c = el.cloneNode(true);
    c.querySelectorAll('.spht,button').forEach((e) => e.remove());
    c.querySelectorAll(BLOCK).forEach((e) => e.after('\n'));
    return c.textContent
      .replace(/[ \t ]+/g, ' ')
      .replace(/ *\n[\s]*/g, '\n')
      .replace(/\s*Show (More|Less)\s*$/, '')
      .trim();
  };
  const pages = [...document.querySelectorAll('a')]
    .map((a) => (a.getAttribute('href') || '').match(/[?&]page=(\d+)/))
    .filter(Boolean)
    .map((m) => Number(m[1]));
  const reviews = [...document.querySelectorAll('article[id*="-review-"]')].map((a) => {
    let opts = {};
    try {
      opts = JSON.parse(a.getAttribute('data-track-in-viewport-options') || '{}');
    } catch {}
    const id = String(opts.survey_response_id || a.id.match(/(\d+)$/)[1]);
    const answers = [...a.querySelectorAll('h4')]
      .filter((h) => /^What /.test(h.textContent.trim()) && h.nextElementSibling)
      .map((h) => [h.textContent.trim(), clean(h.nextElementSibling)]);
    const leaves = [...a.querySelectorAll('div,span,p,time')]
      .filter((e) => e.children.length === 0)
      .map((e) => e.textContent.replace(/\s+/g, ' ').trim().replace(/^🔎\s*/u, ''))
      .filter(Boolean);
    // The header runs avatar initials ("FB", "🔎S"), name, role, company size,
    // then the date: "12/7/2026", or "Updated 12/1/2026" on an edited review.
    const dateAt = leaves.findIndex((t) => /^(Updated )?\d{1,2}\/\d{1,2}\/\d{4}$/.test(t));
    const before = leaves.slice(0, Math.max(0, dateAt)).filter((t, i) => !(i === 0 && t.length <= 3 && !/\p{Ll}/u.test(t)));
    const size = before.find((t) => /emp\.\)$/.test(t)) || '';
    const [reviewer = '', ...rest] = before.filter((t) => t !== size);
    // published_date (YYYYMMDD) is in the tracking data even when the visible date isn't plain.
    const pd = String(opts.published_date || '');
    const shown = (leaves[dateAt] || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    const date = /^\d{8}$/.test(pd)
      ? `${pd.slice(0, 4)}-${pd.slice(4, 6)}-${pd.slice(6)}`
      : shown
        ? `${shown[3]}-${shown[1].padStart(2, '0')}-${shown[2].padStart(2, '0')}`
        : '';
    const review = {
      id,
      slug: a.id,
      date,
      title: (leaves.find((t) => /^".*"$/s.test(t)) || '').replace(/^"|"$/g, ''),
      rating: leaves.find((t) => /^\d(\.\d)?\/5$/.test(t)) || '',
      reviewer,
      role: rest.join(', '),
      company_size: size,
      review_source: (leaves.find((t) => /^Source: /.test(t)) || '').replace(/^Source: /, ''),
      answers,
    };
    review.h = fnv(JSON.stringify([review.id, review.date, review.title, review.reviewer, review.role, review.company_size, review.review_source, review.answers]));
    return review;
  });
  const result = {
    url: location.origin + location.pathname,
    page: Number(new URLSearchParams(location.search).get('page') || 1),
    last_page: Math.max(1, ...pages),
    blocked: reviews.length === 0 && /captcha|enable JS|Access denied/i.test(document.body.innerText),
    reviews,
  };
  const pre = document.createElement('pre');
  pre.textContent = JSON.stringify(result);
  document.body.replaceChildren(pre);
  return `${reviews.length} reviews on page ${result.page} of ${result.last_page}${result.blocked ? ' (blocked: captcha or bot wall)' : ''}`;
})();
