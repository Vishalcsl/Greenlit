// Fetches pages that visitors and the model choose, so every request is treated as hostile:
// public addresses only (checked at connect time, on every redirect), size and time limits.
import http from 'node:http';
import https from 'node:https';
import dns from 'node:dns';
import net from 'node:net';
import zlib from 'node:zlib';

const MAX_BYTES = 4_000_000;
const UA = 'Mozilla/5.0 (compatible; GreenlitBot/1.0; OAuth setup guide research)';

const blocked = new net.BlockList();
for (const [ip, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3],
]) blocked.addSubnet(ip, bits, 'ipv4');
// Only global unicast IPv6 (2000::/3) is allowed, minus the ranges that embed IPv4 addresses.
const globalV6 = new net.BlockList();
globalV6.addSubnet('2000::', 3, 'ipv6');
const tunnelV6 = new net.BlockList();
tunnelV6.addSubnet('2002::', 16, 'ipv6');
tunnelV6.addSubnet('2001::', 32, 'ipv6');

export function isPublicAddress(ip) {
  if (net.isIPv4(ip)) return !blocked.check(ip, 'ipv4');
  if (net.isIPv6(ip)) return globalV6.check(ip, 'ipv6') && !tunnelV6.check(ip, 'ipv6');
  return false;
}

function publicLookup(hostname, options, callback) {
  dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err);
    const bad = addresses.find((a) => !isPublicAddress(a.address));
    if (bad || !addresses.length) return callback(new Error('That address is not on the public internet'));
    if (options.all) callback(null, addresses);
    else callback(null, addresses[0].address, addresses[0].family);
  });
}

export function parsePublicUrl(input) {
  let url;
  try { url = new URL(input); } catch { throw new Error(`Not a valid URL: ${input}`); }
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Only http and https links are supported');
  if (url.username || url.password) throw new Error('Links with embedded credentials are not supported');
  if (url.port && !['80', '443'].includes(url.port)) throw new Error('Only standard web ports are supported');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(host) && !isPublicAddress(host)) throw new Error('That address is not on the public internet');
  return url;
}

function requestOnce(url, { method = 'GET', headers = {}, body, timeout = 15_000 }) {
  return new Promise((resolve, reject) => {
    const lib = url.protocol === 'https:' ? https : http;
    const req = lib.request(url, {
      method,
      lookup: publicLookup,
      signal: AbortSignal.timeout(timeout),
      headers: {
        'user-agent': UA,
        accept: 'text/html,application/json,text/plain,*/*',
        'accept-language': 'en-US,en;q=0.9', // Google serves docs in the language of the server's location otherwise
        'accept-encoding': 'gzip, deflate, br',
        ...headers,
      },
    }, (res) => {
      const encoding = res.headers['content-encoding'];
      const decoder = { gzip: zlib.createGunzip, br: zlib.createBrotliDecompress, deflate: zlib.createInflate }[encoding]?.();
      const stream = decoder ? res.pipe(decoder) : res;
      const chunks = [];
      let size = 0;
      const finish = () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString('utf8') });
      res.on('error', reject);
      stream.on('error', reject);
      stream.on('data', (c) => {
        size += c.length;
        if (size > MAX_BYTES) { req.destroy(); finish(); return; }
        chunks.push(c);
      });
      stream.on('end', finish);
    });
    req.on('error', (e) => reject(e.name === 'TimeoutError' || e.name === 'AbortError' ? new Error('Timed out') : e));
    req.end(body);
  });
}

export async function safeFetch(input, options = {}) {
  let url = parsePublicUrl(input);
  for (let hop = 0; hop < 6; hop++) {
    const res = await requestOnce(url, options);
    const next = res.headers.location;
    if (res.status >= 300 && res.status < 400 && next && options.redirect !== 'manual') {
      url = parsePublicUrl(new URL(next, url).href);
      continue;
    }
    return { ...res, url: url.href };
  }
  throw new Error('Too many redirects');
}

const ENTITIES = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—', hellip: '…' };
const codePoint = (n) => (n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '');
export const decodeEntities = (s) => s
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => codePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => codePoint(Number(d)))
  .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);

export function htmlToText(html) {
  return decodeEntities(html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|svg|noscript|template)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/(p|div|li|h[1-6]|tr|td|th|section|pre|dt|dd)>|<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' '))
    .replace(/[​‌‍﻿⁠]/g, '')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .trim();
}

export function extractLinks(html, base) {
  const out = new Map();
  for (const m of html.matchAll(/<a\b[^>]*?href=["']([^"'#]+)[^"']*["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    try {
      const url = new URL(decodeEntities(m[1]), base);
      if (url.protocol.startsWith('http') && !out.has(url.href)) out.set(url.href, htmlToText(m[2]).slice(0, 90));
    } catch { /* unparseable link */ }
  }
  return [...out].map(([url, text]) => ({ url, text }));
}

/** Reads a page as text. `thin` means we got a shell with no content, usually a JavaScript-only site. */
export async function readPage(input) {
  const res = await safeFetch(input);
  const type = res.headers['content-type'] ?? '';
  if (/pdf|image|octet-stream|zip|video|audio/.test(type)) throw new Error(`Cannot read this file type (${type})`);
  const isHtml = type.includes('html') || /^\s*<(!doctype|html)/i.test(res.body);
  const text = isHtml ? htmlToText(res.body) : res.body;
  const title = isHtml ? htmlToText(res.body.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '') : '';
  return { url: res.url, status: res.status, title, text, thin: isHtml && text.length < 400, links: isHtml ? extractLinks(res.body, res.url) : [] };
}
