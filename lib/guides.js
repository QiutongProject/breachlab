'use strict';

const fs = require('fs');
const path = require('path');
const { renderMarkdown } = require('./markdown');

const GUIDE_DIR = path.join(__dirname, '..', 'content', 'guides');
let cache = null;

function parseFrontMatter(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) return { meta: {}, body: raw };
  const meta = {};
  for (const line of match[1].split(/\r?\n/)) {
    if (!line.trim()) continue;
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim();
    const value = line.slice(idx + 1).trim();
    meta[key] = value;
  }
  return { meta, body: match[2] };
}

function loadGuides() {
  if (cache) return cache;
  const files = fs
    .readdirSync(GUIDE_DIR)
    .filter((name) => name.endsWith('.md'))
    .sort();
  const guides = files.map((file) => {
    const raw = fs.readFileSync(path.join(GUIDE_DIR, file), 'utf8');
    const { meta, body } = parseFrontMatter(raw);
    const rendered = renderMarkdown(body);
    const charCount = body.replace(/\s+/g, '').length;
    return {
      slug: meta.slug || file.replace(/\.md$/, ''),
      title: meta.title || file,
      order: Number(meta.order || 999),
      level: Number(meta.level || 1),
      minutes: Number(meta.minutes || 15),
      tags: (meta.tags || '').split(/[,，]/).map((t) => t.trim()).filter(Boolean),
      summary: meta.summary || '',
      html: rendered.html,
      toc: rendered.toc,
      charCount,
    };
  });
  guides.sort((a, b) => a.order - b.order);
  cache = guides;
  return guides;
}

function guideMeta(guide) {
  const { html, toc, ...meta } = guide;
  return { ...meta, sections: toc.length };
}

function getGuide(slug) {
  return loadGuides().find((g) => g.slug === slug) || null;
}

module.exports = { loadGuides, guideMeta, getGuide };
