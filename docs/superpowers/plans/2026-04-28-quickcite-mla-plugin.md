# QuickCite MLA Plugin Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build an Obsidian plugin that converts a pasted URL into a standard MLA web citation with local metadata extraction, visible missing-field placeholders, and optional AI refinement.

**Architecture:** Keep citation formatting and metadata parsing in a small testable CommonJS core module. Keep Obsidian-specific behavior in `main.js`: editor selection/current-line lookup, webpage fetching, replacement, settings UI, and optional AI call.

**Tech Stack:** Obsidian plugin API, vanilla JavaScript CommonJS, Node built-in test runner for core behavior.

---

## Chunk 1: Testable Core

### Task 1: Citation Formatting and Metadata Parsing

**Files:**
- Create: `src/core.js`
- Create: `test/core.test.js`

- [ ] Write failing tests for MLA formatting with present and missing metadata.
- [ ] Write failing tests for title, site name, author, and date extraction from common HTML metadata.
- [ ] Implement `buildMlaCitation`, `extractMetadata`, `formatAccessDate`, and URL helpers.
- [ ] Run `node --test`.

## Chunk 2: Obsidian Plugin Shell

### Task 2: Editor Command and Settings

**Files:**
- Create: `main.js`
- Create: `manifest.json`
- Create: `styles.css`
- Create: `README.md`
- Create: `LICENSE`
- Create: `package.json`

- [ ] Register `quickcite-convert-url-to-mla`.
- [ ] Read selected URL or current-line URL, fetch HTML, parse metadata, optionally refine missing fields with AI, and replace only the URL text.
- [ ] Add settings for AI refinement, API key, endpoint, and model.
- [ ] Document purpose, usage, settings, and submission files.
- [ ] Run `node --test`.
