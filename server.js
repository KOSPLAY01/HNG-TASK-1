import express from "express";
import pkg from "pg";
import dotenv from "dotenv";
import crypto from "crypto";
import morgan from "morgan";
import cors from "cors";
import { body, query, validationResult } from "express-validator";

dotenv.config();

const { Pool } = pkg;
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

const app = express();
app.use(express.json());
app.use(morgan("dev"));
app.use(cors());

// ====================== DATABASE SETUP ======================
async function initDB() {
  const createTableQuery = `
    CREATE TABLE IF NOT EXISTS strings (
      id TEXT PRIMARY KEY,
      value TEXT UNIQUE NOT NULL,
      length INTEGER NOT NULL,
      is_palindrome BOOLEAN NOT NULL,
      unique_characters INTEGER NOT NULL,
      word_count INTEGER NOT NULL,
      sha256_hash TEXT NOT NULL,
      character_frequency_map JSONB NOT NULL,
      created_at TIMESTAMP DEFAULT NOW()
    );
  `;
  await pool.query(createTableQuery);
  console.log("✅ Database initialized");
}
initDB();

// ====================== UTILITIES ======================
function computeProperties(value) {
  const length = [...value].length;
  const normalized = value.toLowerCase().replace(/\s+/g, "");
  const is_palindrome = normalized === [...normalized].reverse().join("");
  const chars = [...value];
  const charFreq = {};
  for (const ch of chars) charFreq[ch] = (charFreq[ch] || 0) + 1;
  const unique_characters = Object.keys(charFreq).length;
  const word_count = value.trim() === "" ? 0 : value.trim().split(/\s+/).length;
  const sha256_hash = crypto.createHash("sha256").update(value).digest("hex");

  return {
    length,
    is_palindrome,
    unique_characters,
    word_count,
    sha256_hash,
    character_frequency_map: charFreq,
  };
}

// ====================== NLP PARSER ======================
function parseNaturalLanguageQuery(q) {
  const original = q;
  q = q.toLowerCase().trim();
  const parsed = {};

  if (/\b(single word|one word|one-word)\b/.test(q)) parsed.word_count = 1;
  if (/\bpalindrom(e|es|ic)?\b/.test(q)) parsed.is_palindrome = true;

  const longerMatch = q.match(/longer than (\d+) characters?/);
  if (longerMatch) parsed.min_length = Number(longerMatch[1]) + 1;

  const containsMatch = q.match(/contain(?:ing|s)? (?:the )?letter '?([a-z])'?/);
  if (containsMatch) parsed.contains_character = containsMatch[1];

  if (/first vowel/.test(q)) parsed.contains_character = "a";

  const wordWord = q.match(/\b(one|two|three|four|five)\b words?/);
  if (wordWord) {
    const map = { one: 1, two: 2, three: 3, four: 4, five: 5 };
    parsed.word_count = map[wordWord[1]];
  }

  if (Object.keys(parsed).length === 0) return null;
  return { original, parsed_filters: parsed };
}

// ====================== ROUTES ======================

// ✅ NLP FILTER FIRST
app.get("/strings/filter-by-natural-language", async (req, res) => {
  const { query: q } = req.query;
  if (!q) return res.status(400).json({ error: "query is required" });

  const interpreted = parseNaturalLanguageQuery(q);
  if (!interpreted)
    return res.status(400).json({ error: "Unable to parse natural language query" });

  const pf = interpreted.parsed_filters;
  let queryStr = "SELECT * FROM strings WHERE 1=1";
  const params = [];
  let idx = 1;

  if (pf.is_palindrome !== undefined) {
    queryStr += ` AND is_palindrome = $${idx++}`;
    params.push(pf.is_palindrome);
  }
  if (pf.word_count !== undefined) {
    queryStr += ` AND word_count = $${idx++}`;
    params.push(pf.word_count);
  }
  if (pf.min_length !== undefined) {
    queryStr += ` AND length >= $${idx++}`;
    params.push(pf.min_length);
  }
  if (pf.max_length !== undefined) {
    queryStr += ` AND length <= $${idx++}`;
    params.push(pf.max_length);
  }
  if (pf.contains_character !== undefined) {
    queryStr += ` AND character_frequency_map ? $${idx++}`;
    params.push(pf.contains_character);
  }

  const { rows } = await pool.query(queryStr, params);
  return res.json({
    data: rows,
    count: rows.length,
    interpreted_query: interpreted,
  });
});

// ====================== POST /strings ======================
app.post(
  "/strings",
  body("value").exists().withMessage("value is required").isString().withMessage("value must be a string"),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty())
      return res.status(400).json({ errors: errors.array() });

    const { value } = req.body;
    if (typeof value !== "string")
      return res.status(422).json({ error: "value must be a string" });

    const props = computeProperties(value);
    const check = await pool.query("SELECT * FROM strings WHERE id = $1", [
      props.sha256_hash,
    ]);
    if (check.rows.length > 0)
      return res.status(409).json({ error: "String already exists" });

    const insert = `
      INSERT INTO strings (id, value, length, is_palindrome, unique_characters, word_count, sha256_hash, character_frequency_map)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *;
    `;
    const values = [
      props.sha256_hash,
      value,
      props.length,
      props.is_palindrome,
      props.unique_characters,
      props.word_count,
      props.sha256_hash,
      JSON.stringify(props.character_frequency_map),
    ];

    const { rows } = await pool.query(insert, values);
    const record = {
      id: props.sha256_hash,
      value,
      properties: props,
      created_at: rows[0].created_at,
    };
    return res.status(201).json(record);
  }
);

// ====================== GET /strings (LIST + FILTERS) ======================
app.get(
  "/strings",
  query("is_palindrome").optional().isBoolean().toBoolean(),
  query("min_length").optional().isInt({ min: 0 }).toInt(),
  query("max_length").optional().isInt({ min: 0 }).toInt(),
  query("word_count").optional().isInt({ min: 0 }).toInt(),
  query("contains_character").optional().isString().isLength({ min: 1, max: 1 }),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty())
      return res.status(400).json({ errors: errors.array() });

    let queryStr = "SELECT * FROM strings WHERE 1=1";
    const params = [];
    let idx = 1;

    const { is_palindrome, min_length, max_length, word_count, contains_character } = req.query;

    if (is_palindrome !== undefined) {
      queryStr += ` AND is_palindrome = $${idx++}`;
      params.push(is_palindrome === "true" || is_palindrome === true);
    }
    if (min_length !== undefined) {
      queryStr += ` AND length >= $${idx++}`;
      params.push(Number(min_length));
    }
    if (max_length !== undefined) {
      queryStr += ` AND length <= $${idx++}`;
      params.push(Number(max_length));
    }
    if (word_count !== undefined) {
      queryStr += ` AND word_count = $${idx++}`;
      params.push(Number(word_count));
    }
    if (contains_character !== undefined) {
      queryStr += ` AND character_frequency_map ? $${idx++}`;
      params.push(contains_character);
    }

    const { rows } = await pool.query(queryStr, params);
    return res.json({
      data: rows,
      count: rows.length,
      filters_applied: req.query,
    });
  }
);

// ====================== GET /strings/:value ======================
app.get("/strings/:value", async (req, res) => {
  const value = decodeURIComponent(req.params.value);
  const hash = crypto.createHash("sha256").update(value).digest("hex");
  const { rows } = await pool.query("SELECT * FROM strings WHERE id = $1", [hash]);
  if (rows.length === 0)
    return res.status(404).json({ error: "String not found" });

  const s = rows[0];
  return res.json({
    id: s.id,
    value: s.value,
    properties: {
      length: s.length,
      is_palindrome: s.is_palindrome,
      unique_characters: s.unique_characters,
      word_count: s.word_count,
      sha256_hash: s.sha256_hash,
      character_frequency_map: s.character_frequency_map,
    },
    created_at: s.created_at,
  });
});

// ====================== DELETE /strings/:value ======================
app.delete("/strings/:value", async (req, res) => {
  const value = decodeURIComponent(req.params.value);
  const hash = crypto.createHash("sha256").update(value).digest("hex");
  const del = await pool.query("DELETE FROM strings WHERE id = $1 RETURNING *", [hash]);
  if (del.rowCount === 0)
    return res.status(404).json({ error: "String not found" });
  return res.status(204).send();
});

// ====================== HEALTH CHECK ======================
app.get("/", (req, res) => res.send({ status: "ok" }));

// ====================== SERVER START ======================
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`🚀 String Analyzer running on port ${PORT}`));
