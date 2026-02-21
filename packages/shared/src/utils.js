export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function chunk(array, size) {
  const chunks = [];
  for (let i = 0; i < array.length; i += size) {
    chunks.push(array.slice(i, i + size));
  }
  return chunks;
}

export function sanitizeHtml(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatDate(date = new Date()) {
  return date.toISOString().split('T')[0];
}

export async function retry(fn, { attempts = 3, delay = 1000, backoff = 2 } = {}) {
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      if (i === attempts - 1) throw err;
      await sleep(delay * backoff ** i);
    }
  }
}

export function truncate(str, maxLen = 200) {
  if (str.length <= maxLen) return str;
  return str.slice(0, maxLen - 3) + '...';
}
