const MONTHS = ["Jan.", "Feb.", "Mar.", "Apr.", "May", "June", "July", "Aug.", "Sept.", "Oct.", "Nov.", "Dec."];
const URL_PATTERN = /https?:\/\/[^\s<>"'`]+/i;
const DOI_PATTERN = /10\.\d{4,9}\/[-._;()/:A-Z0-9]+/i;
const CROSSREF_WORKS_BASE_URL = "https://api.crossref.org/works";

function buildMlaCitation(metadata) {
  const author = formatAuthor(metadata.author);
  const title = cleanText(metadata.title) || "[MISSING TITLE]";
  const siteName = cleanText(metadata.siteName) || "[MISSING WEBSITE]";
  const publishedDate = formatPublicationDate(metadata.publishedDate) || "[MISSING DATE]";
  const url = cleanUrl(metadata.url) || "[MISSING URL]";
  const accessDate = formatAccessDate(metadata.accessDate || new Date());

  return `${withTerminalPunctuation(author)} "${title}." ${siteName}, ${publishedDate}, ${url}. Accessed ${accessDate}.`;
}

function extractMetadata(html, sourceUrl) {
  const jsonLd = extractJsonLdMetadata(html);
  const title =
    readMeta(html, ["og:title", "twitter:title", "citation_title"]) ||
    jsonLd.title ||
    readTitle(html);
  const siteName =
    readMeta(html, ["og:site_name", "application-name"]) ||
    jsonLd.siteName ||
    hostnameFromUrl(sourceUrl);
  const author =
    readMeta(html, ["author", "article:author", "citation_author", "twitter:creator"]) ||
    jsonLd.author;
  const publishedDate =
    readMeta(html, [
      "article:published_time",
      "datePublished",
      "date",
      "dc.date",
      "DC.date.issued",
      "citation_publication_date",
    ]) ||
    jsonLd.publishedDate;

  return omitEmpty({ author, title, siteName, publishedDate });
}

function extractDoi(value) {
  const match = cleanText(value).match(DOI_PATTERN);
  return match ? trimTrailingPunctuation(match[0]).toLowerCase() : "";
}

function buildCrossrefWorksUrl({ doi, query }) {
  if (doi) return `${CROSSREF_WORKS_BASE_URL}/${encodeURIComponent(doi)}`;
  if (query) return `${CROSSREF_WORKS_BASE_URL}?rows=1&query.bibliographic=${encodeURIComponent(query)}`;
  return "";
}

function crossrefWorkToMetadata(work) {
  if (!work || typeof work !== "object") return {};

  const doiUrl = work.DOI ? `https://doi.org/${work.DOI}` : "";
  return omitEmpty({
    author: crossrefAuthorsToText(work.author),
    title: firstArrayString(work.title),
    siteName: firstArrayString(work["container-title"]) || firstArrayString(work.publisher ? [work.publisher] : []),
    publishedDate: crossrefDateToIso(work.published || work["published-print"] || work["published-online"] || work.created),
    url: firstString(work.URL, doiUrl),
  });
}

function crossrefAuthorsToText(authors) {
  if (!Array.isArray(authors)) return "";
  return authors
    .map((author) => cleanPersonName(firstString([author.given, author.family].filter(Boolean).join(" "), author.name)))
    .filter(Boolean)
    .join(" and ");
}

function crossrefDateToIso(date) {
  const parts = date && Array.isArray(date["date-parts"]) && date["date-parts"][0];
  if (!Array.isArray(parts) || !parts[0]) return "";

  const year = String(parts[0]).padStart(4, "0");
  const month = String(parts[1] || 1).padStart(2, "0");
  const day = String(parts[2] || 1).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function firstArrayString(value) {
  return Array.isArray(value) ? firstString(...value) : firstString(value);
}

function extractJsonLdMetadata(html) {
  const scripts = [...html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];

  for (const script of scripts) {
    const raw = decodeHtml(stripTags(script[1]).trim());
    if (!raw) continue;

    const parsed = parseJsonLenient(raw);
    const candidates = flattenJsonLd(parsed);

    for (const item of candidates) {
      if (!item || typeof item !== "object") continue;

      const author = normalizeAuthor(item.author || item.creator);
      const publisher = item.publisher && typeof item.publisher === "object" ? item.publisher.name : item.publisher;
      const siteName = item.isPartOf && typeof item.isPartOf === "object" ? item.isPartOf.name : publisher;

      return omitEmpty({
        author,
        title: firstString(item.headline, item.name),
        siteName: firstString(siteName),
        publishedDate: firstString(item.datePublished, item.dateModified),
      });
    }
  }

  return {};
}

function readMeta(html, names) {
  for (const name of names) {
    const pattern = new RegExp(`<meta\\b(?=[^>]*(?:name|property|itemprop)=["']${escapeRegExp(name)}["'])(?=[^>]*content=["']([^"']+)["'])[^>]*>`, "i");
    const reversePattern = new RegExp(`<meta\\b(?=[^>]*content=["']([^"']+)["'])(?=[^>]*(?:name|property|itemprop)=["']${escapeRegExp(name)}["'])[^>]*>`, "i");
    const match = html.match(pattern) || html.match(reversePattern);
    if (match) return cleanText(decodeHtml(match[1]));
  }

  return "";
}

function readTitle(html) {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return match ? cleanText(decodeHtml(stripTags(match[1]))) : "";
}

function formatAuthor(author) {
  const cleaned = cleanPersonName(author);
  if (!cleaned) return "[MISSING AUTHOR]";

  const authors = splitAuthorList(cleaned);
  if (authors.length >= 3) return `${invertPersonalName(authors[0])}, et al.`;
  if (authors.length === 2) return `${invertPersonalName(authors[0])}, and ${authors[1]}`;
  if (cleaned.includes(",")) return cleaned;

  return invertPersonalName(cleaned);
}

function splitAuthorList(author) {
  return author
    .split(/\s+and\s+/i)
    .map(cleanPersonName)
    .filter(Boolean);
}

function invertPersonalName(author) {
  const cleaned = cleanPersonName(author);
  if (!cleaned) return "";
  if (cleaned.includes(",")) return cleaned;

  const parts = cleaned.split(/\s+/);
  if (parts.length < 2) return cleaned;

  const last = parts.pop();
  return `${last}, ${parts.join(" ")}`;
}

function withTerminalPunctuation(value) {
  return /[.!?]$/.test(value) ? value : `${value}.`;
}

function formatPublicationDate(dateValue) {
  if (!dateValue) return "";
  const date = parseDate(dateValue);
  if (!date) return cleanText(dateValue);
  return formatAccessDate(date);
}

function formatAccessDate(dateValue) {
  const date = dateValue instanceof Date ? dateValue : parseDate(dateValue);
  if (!date || Number.isNaN(date.getTime())) return "[MISSING ACCESS DATE]";
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

function parseDate(dateValue) {
  if (dateValue instanceof Date) return dateValue;
  if (typeof dateValue !== "string") return null;

  const isoLike = Date.parse(dateValue);
  if (!Number.isNaN(isoLike)) return new Date(isoLike);

  const match = dateValue.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (!match) return null;

  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
}

function findUrlInLine(line) {
  const match = line.match(URL_PATTERN);
  if (!match) return null;

  const trimmed = trimTrailingPunctuation(match[0]);
  return {
    url: trimmed,
    start: match.index,
    end: match.index + trimmed.length,
  };
}

function findStandaloneUrlsInText(text) {
  const matches = [];
  let offset = 0;

  for (const line of String(text).split("\n")) {
    const trimmed = line.trim();
    const found = findUrlInLine(trimmed);

    if (found && found.url === trimmed) {
      const leadingWhitespace = line.length - line.trimStart().length;
      matches.push({
        url: found.url,
        start: offset + leadingWhitespace,
        end: offset + leadingWhitespace + found.url.length,
      });
    }

    offset += line.length + 1;
  }

  return matches;
}

function isUrl(value) {
  if (!value) return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch (_error) {
    return false;
  }
}

function cleanUrl(value) {
  return trimTrailingPunctuation(cleanText(value));
}

function trimTrailingPunctuation(value) {
  return value.replace(/[).,;:!?]+$/g, "");
}

function cleanText(value) {
  if (value === null || value === undefined) return "";
  return String(value).replace(/\s+/g, " ").trim();
}

function cleanPersonName(value) {
  return cleanText(value)
    .replace(/^[\[(\{]+/g, "")
    .replace(/[\])\}]+$/g, "")
    .trim();
}

function stripTags(value) {
  return String(value).replace(/<[^>]+>/g, "");
}

function decodeHtml(value) {
  return String(value)
    .replace(/&quot;/g, '"')
    .replace(/&#34;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_match, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([a-f0-9]+);/gi, (_match, code) => String.fromCodePoint(parseInt(code, 16)));
}

function parseJsonLenient(raw) {
  try {
    return JSON.parse(raw);
  } catch (_error) {
    return null;
  }
}

function flattenJsonLd(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value.flatMap(flattenJsonLd);
  if (value["@graph"]) return flattenJsonLd(value["@graph"]);
  return [value];
}

function normalizeAuthor(author) {
  if (Array.isArray(author)) return author.map(normalizeAuthor).filter(Boolean).join(" and ");
  if (author && typeof author === "object") return firstString(author.name, author.givenName && author.familyName ? `${author.givenName} ${author.familyName}` : "");
  return firstString(author);
}

function hostnameFromUrl(sourceUrl) {
  try {
    return new URL(sourceUrl).hostname.replace(/^www\./, "");
  } catch (_error) {
    return "";
  }
}

function firstString(...values) {
  for (const value of values) {
    if (typeof value === "string" && cleanText(value)) return cleanText(value);
  }
  return "";
}

function omitEmpty(value) {
  return Object.fromEntries(Object.entries(value).filter(([, item]) => cleanText(item)));
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

module.exports = {
  buildMlaCitation,
  buildCrossrefWorksUrl,
  cleanUrl,
  crossrefWorkToMetadata,
  extractDoi,
  extractMetadata,
  findStandaloneUrlsInText,
  findUrlInLine,
  formatAccessDate,
  formatAuthor,
  formatPublicationDate,
  isUrl,
};
