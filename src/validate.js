'use strict';
// Input rules for internships. Returns a list of { field, message }; an empty list means valid.
const DOMAINS = ["Cloud Computing", "Content Writing", "Cyber Security", "Data Analytics", "Digital Marketing", "Full Stack Development", "Python Development", "UI/UX"];
const MODES = ['Remote', 'Hybrid', 'On-site'];
const FIELDS = ['id', 'title', 'domain', 'mode', 'location', 'skills', 'openings', 'duration_weeks', 'apply_by',
  'applications_open', 'summary', 'team', 'organisation'];
const REQUIRED = ['id', 'title', 'domain', 'mode', 'location', 'skills', 'openings', 'duration_weeks', 'apply_by'];

function isRealDate(text) {
  if (typeof text !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const d = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === text;
}

/** partial = true for PATCH: only check fields that are present, and id may not change. */
function validateInternship(body, { partial = false } = {}) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    return [{ field: 'body', message: 'Send a JSON object' }];
  }
  const errors = [];
  const has = (f) => Object.prototype.hasOwnProperty.call(body, f);

  // Done for you: unknown fields are rejected, so clients cannot set columns you did not plan for.
  for (const key of Object.keys(body)) {
    if (!FIELDS.includes(key)) errors.push({ field: key, message: 'Unknown field' });
  }
  if (!partial) {
    for (const f of REQUIRED) if (!has(f)) errors.push({ field: f, message: 'Required' });
  }

  const isStr = (v) => typeof v === 'string';
  const len = (v) => v.trim().length;
  const isInt = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
  const bad = (field, message) => errors.push({ field, message });

  if (has('id')) {
    if (partial) bad('id', 'The id cannot be changed');
    else if (!isStr(body.id) || !/^INT-\d{3,}$/.test(body.id)) bad('id', 'Use INT- followed by at least 3 digits');
  }
  if (has('title') && !(isStr(body.title) && len(body.title) >= 3 && len(body.title) <= 80)) bad('title', '3-80 characters');
  if (has('domain') && !DOMAINS.includes(body.domain)) bad('domain', `One of: ${DOMAINS.join(', ')}`);
  if (has('mode') && !MODES.includes(body.mode)) bad('mode', `One of: ${MODES.join(', ')}`);
  if (has('location') && !(isStr(body.location) && len(body.location) >= 2 && len(body.location) <= 60)) bad('location', '2-60 characters');
  if (has('skills')) {
    const s = body.skills;
    const okSkills = Array.isArray(s) && s.length >= 1 && s.length <= 8 &&
      s.every((x) => isStr(x) && len(x) >= 1 && len(x) <= 30);
    if (!okSkills) bad('skills', '1-8 skills, each 1-30 characters');
  }
  if (has('openings') && !isInt(body.openings, 1, 50)) bad('openings', 'A whole number from 1 to 50');
  if (has('duration_weeks') && !isInt(body.duration_weeks, 1, 26)) bad('duration_weeks', 'A whole number from 1 to 26');
  if (has('apply_by') && !isRealDate(body.apply_by)) bad('apply_by', 'A real date as YYYY-MM-DD');
  if (has('applications_open') && typeof body.applications_open !== 'boolean') bad('applications_open', 'true or false');
  for (const f of ['summary', 'team', 'organisation']) {
    if (has(f) && !(isStr(body[f]) && body[f].length <= 300)) bad(f, 'Text up to 300 characters');
  }

  return errors;
}

module.exports = { validateInternship, isRealDate, DOMAINS, MODES, FIELDS };
