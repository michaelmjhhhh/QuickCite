const test = require("node:test");
const assert = require("node:assert/strict");

const {
  buildMlaCitation,
  buildCrossrefWorksUrl,
  crossrefWorkToMetadata,
  extractDoi,
  extractMetadata,
  findStandaloneUrlsInText,
  formatAccessDate,
  findUrlInLine,
} = require("../src/core");

test("formats MLA citation with complete webpage metadata", () => {
  const citation = buildMlaCitation({
    author: "Jane Smith",
    title: "How Research Tools Changed Writing",
    siteName: "Example Review",
    publishedDate: "2025-03-12",
    url: "https://example.com/research-tools",
    accessDate: new Date("2026-04-28T12:00:00Z"),
  });

  assert.equal(
    citation,
    'Smith, Jane. "How Research Tools Changed Writing." Example Review, 12 Mar. 2025, https://example.com/research-tools. Accessed 28 Apr. 2026.'
  );
});

test("leaves visible placeholders for missing author and publication date", () => {
  const citation = buildMlaCitation({
    title: "Page Title",
    siteName: "Website Name",
    url: "https://example.com/page",
    accessDate: new Date("2026-04-28T12:00:00Z"),
  });

  assert.equal(
    citation,
    '[MISSING AUTHOR]. "Page Title." Website Name, [MISSING DATE], https://example.com/page. Accessed 28 Apr. 2026.'
  );
});

test("extracts metadata from OpenGraph, standard meta, and JSON-LD", () => {
  const html = `
    <!doctype html>
    <html>
      <head>
        <meta property="og:title" content="Open Graph Title">
        <meta property="og:site_name" content="Example Site">
        <meta name="author" content="Alex Chen">
        <script type="application/ld+json">
          {
            "@type": "Article",
            "datePublished": "2024-11-03T09:15:00Z"
          }
        </script>
      </head>
    </html>
  `;

  assert.deepEqual(extractMetadata(html, "https://example.com/story"), {
    author: "Alex Chen",
    title: "Open Graph Title",
    siteName: "Example Site",
    publishedDate: "2024-11-03T09:15:00Z",
  });
});

test("falls back to title tag and hostname for sparse pages", () => {
  const metadata = extractMetadata(
    "<html><head><title>Fallback Title - Noise</title></head></html>",
    "https://news.example.org/post"
  );

  assert.deepEqual(metadata, {
    title: "Fallback Title - Noise",
    siteName: "news.example.org",
  });
});

test("formats access dates in MLA style", () => {
  assert.equal(formatAccessDate(new Date("2026-04-28T00:00:00Z")), "28 Apr. 2026");
});

test("finds a URL range within the current line", () => {
  assert.deepEqual(findUrlInLine("Read https://example.com/a?b=c today"), {
    url: "https://example.com/a?b=c",
    start: 5,
    end: 30,
  });
});

test("finds only standalone URL lines for batch conversion", () => {
  const text = [
    "https://example.com",
    "",
    "Already cited https://doi.org/10.1234/example. Accessed 28 Apr. 2026.",
    "  https://doi.org/10.1038/s41586-020-2649-2  ",
  ].join("\n");

  assert.deepEqual(findStandaloneUrlsInText(text), [
    { url: "https://example.com", start: 0, end: 19 },
    { url: "https://doi.org/10.1038/s41586-020-2649-2", start: 93, end: 134 },
  ]);
});

test("extracts DOI from DOI URLs and plain DOI text", () => {
  assert.equal(extractDoi("https://doi.org/10.1038/s41586-020-2649-2"), "10.1038/s41586-020-2649-2");
  assert.equal(extractDoi("doi:10.1126/science.169.3946.635"), "10.1126/science.169.3946.635");
});

test("builds Crossref API URLs for DOI and bibliographic lookup", () => {
  assert.equal(
    buildCrossrefWorksUrl({ doi: "10.1038/s41586-020-2649-2" }),
    "https://api.crossref.org/works/10.1038%2Fs41586-020-2649-2"
  );
  assert.equal(
    buildCrossrefWorksUrl({ query: "A scholarly article title" }),
    "https://api.crossref.org/works?rows=1&query.bibliographic=A%20scholarly%20article%20title"
  );
});

test("maps Crossref work metadata into MLA citation metadata", () => {
  const work = {
    DOI: "10.1234/example.1",
    title: ["Sample Article"],
    "container-title": ["Journal of Examples"],
    author: [
      { given: "Jane", family: "Smith" },
      { given: "Alex", family: "Chen" },
    ],
    published: { "date-parts": [[2025, 3, 12]] },
    URL: "https://doi.org/10.1234/example.1",
  };

  assert.deepEqual(crossrefWorkToMetadata(work), {
    author: "Jane Smith and Alex Chen",
    title: "Sample Article",
    siteName: "Journal of Examples",
    publishedDate: "2025-03-12",
    url: "https://doi.org/10.1234/example.1",
  });
});

test("cleans bracket artifacts from Crossref author names", () => {
  const work = {
    DOI: "10.59350/t4mar-zgh37",
    title: ["dblp via HTTPS"],
    "container-title": ["Front Matter"],
    author: [{ given: "[Marcel R.", family: "Ackermann" }],
    published: { "date-parts": [[2018, 2, 27]] },
    URL: "https://doi.org/10.59350/t4mar-zgh37",
  };

  assert.equal(crossrefWorkToMetadata(work).author, "Marcel R. Ackermann");
});

test("does not add a duplicate period after author names ending with an initial", () => {
  const citation = buildMlaCitation({
    author: "Marcel R. Ackermann",
    title: "dblp via HTTPS",
    siteName: "Front Matter",
    publishedDate: "2018-02-27",
    url: "https://doi.org/10.59350/t4mar-zgh37",
    accessDate: new Date("2026-04-28T12:00:00Z"),
  });

  assert.equal(
    citation,
    'Ackermann, Marcel R. "dblp via HTTPS." Front Matter, 27 Feb. 2018, https://doi.org/10.59350/t4mar-zgh37. Accessed 28 Apr. 2026.'
  );
});

test("formats two authors in MLA works-cited style", () => {
  const citation = buildMlaCitation({
    author: "Jane Smith and Alex Chen",
    title: "Pair Writing",
    siteName: "Example Journal",
    publishedDate: "2024-01-02",
    url: "https://doi.org/10.1234/pair",
    accessDate: new Date("2026-04-28T12:00:00Z"),
  });

  assert.equal(
    citation,
    'Smith, Jane, and Alex Chen. "Pair Writing." Example Journal, 2 Jan. 2024, https://doi.org/10.1234/pair. Accessed 28 Apr. 2026.'
  );
});

test("formats three or more authors with MLA et al", () => {
  const citation = buildMlaCitation({
    author: "Charles R. Harris and K. Jarrod Millman and Stéfan J. van der Walt",
    title: "Array programming with NumPy",
    siteName: "Nature",
    publishedDate: "2020-09-16",
    url: "https://doi.org/10.1038/s41586-020-2649-2",
    accessDate: new Date("2026-04-28T12:00:00Z"),
  });

  assert.equal(
    citation,
    'Harris, Charles R., et al. "Array programming with NumPy." Nature, 16 Sept. 2020, https://doi.org/10.1038/s41586-020-2649-2. Accessed 28 Apr. 2026.'
  );
});
