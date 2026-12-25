'use strict';
const express = require('express');
const { validateApplication } = require('../shared/validate-application');
const { fail, ok } = require('./app-helpers');
const { rateLimit } = require('./security');

/**
 * POST /api/internships/:id/applications
 * 201 { status: "ok", data: { id, internship_id, created_at } }
 * 400 VALIDATION_ERROR (details: [{ field, message }]), 404 NOT_FOUND,
 * 409 APPLICATIONS_CLOSED or DUPLICATE_APPLICATION, 429 RATE_LIMITED
 */
function applicationsRouter(db, { limit = { windowMs: 10 * 60 * 1000, max: 5 }, logger = { info() {} } } = {}) {
  const router = express.Router();

  router.post('/api/internships/:id/applications', rateLimit(limit), (req, res) => {
    const internship = db.prepare('SELECT id, applications_open FROM internships WHERE id = ?').get(req.params.id);
    if (!internship) return fail(res, 404, 'NOT_FOUND', `No internship with id ${req.params.id}`);
    if (internship.applications_open === 0) {
      return fail(res, 409, 'APPLICATIONS_CLOSED', 'Applications for this internship are closed.');
    }

    const result = validateApplication(req.body || {});
    if (!result.ok) {
      const details = Object.entries(result.errors).map(([field, message]) => ({ field, message }));
      return fail(res, 400, 'VALIDATION_ERROR', 'Some fields are not valid', details);
    }

    const { name, email, portfolio_url: url, message } = result.clean;
    try {
      const info = db.prepare(
        'INSERT INTO applications (internship_id, applicant_name, applicant_email, portfolio_url, message) VALUES (?, ?, ?, ?, ?)'
      ).run(internship.id, name, email, url || null, message || null);
      const row = db.prepare('SELECT id, internship_id, created_at FROM applications WHERE id = ?').get(info.lastInsertRowid);
      // Log ids only: never the name, email, link or message.
      logger.info('application saved', { internship_id: row.internship_id, application_id: row.id, request_id: req.id });
      return ok(res, row, {}, 201);
    } catch (error) {
      if (String(error.message).includes('UNIQUE')) {
        return fail(res, 409, 'DUPLICATE_APPLICATION', 'You have already applied to this internship with this email.');
      }
      throw error;
    }
  });

  return router;
}

module.exports = { applicationsRouter };
