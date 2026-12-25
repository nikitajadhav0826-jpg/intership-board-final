/* fetchJson with retry, for the browser (window.Net) and Node tests.
   Retry only when it may help: network errors and 5xx answers. Never retry 4xx (the request itself is wrong). */
(function (root) {
  'use strict';

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  /**
   * options: { retries = 2, delayMs = 400, fetchImpl = fetch, init = {} }
   * Waits delayMs, then delayMs * 2, ... between tries.
   * Resolves with { status, body } for any 2xx-4xx answer (body = parsed JSON or null).
   * Rejects with an Error after the last failed try (5xx or network error).
   */
  async function fetchJson(url, options = {}) {
    const { retries = 2, delayMs = 400, init = {} } = options;
    const fetchImpl = options.fetchImpl || ((...args) => fetch(...args));
    let lastError;
    for (let attempt = 0; attempt <= retries; attempt += 1) {
      try {
        const response = await fetchImpl(url, init);
        if (response.status < 500) {
          // 2xx-4xx are real answers. 4xx are never retried: the request itself is wrong.
          let body = null;
          try { body = await response.json(); } catch { body = null; }
          return { status: response.status, body };
        }
        lastError = new Error(`Server error ${response.status}`);
      } catch (error) {
        lastError = error; // network error: worth another try
      }
      if (attempt < retries) await sleep(delayMs * 2 ** attempt); // wait, then wait twice as long
    }
    throw lastError;
  }

  const api = { fetchJson, sleep };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Net = api;
})(this);
