'use strict';
// npm run seed   -> creates data/board.db (or DB_FILE) and loads data/internships.json
const path = require('node:path');
const { openDb, seed } = require('../src/db');

const records = require(path.join(__dirname, '..', 'data', 'internships.json')).internships;
const db = openDb();
console.log(`Seeded ${seed(db, records)} internships.`);
db.close();
