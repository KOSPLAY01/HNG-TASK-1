# HNG Task 1: String Properties API

This is a Node.js and Express API server that allows you to submit strings, analyze their properties (like length, palindrome status, word count, etc.), and store the string and its properties in a PostgreSQL database.

The API provides endpoints to create, read, and delete strings. It also features advanced filtering capabilities, allowing you to query the database for strings that match specific properties (e.g., all palindromes, all strings longer than 10 characters). A special natural language endpoint is also included, which can interpret simple English queries (like "single word palindromes") and translate them into the corresponding database filters.

---

## Features

* **Create:** Submit a string via a `POST` request, and the API will automatically compute its properties and store it.
* **Read:** Retrieve a specific string by its value or get a list of all stored strings.
* **Delete:** Remove a string from the database by its value.
* **Property Analysis:** For every string, the API automatically computes and stores:
    * Length
    * Palindrome status (ignores case and whitespace)
    * Unique character count
    * Word count
    * SHA-256 hash (used as the primary key)
    * A character frequency map (as a JSON object)
* **Advanced Filtering:** The `GET /api/strings` endpoint supports query parameters to filter by any of the computed properties.
* **Natural Language Querying:** A `GET /api/strings/filter-by-natural-language` endpoint translates simple phrases into database filters.

---

## Technology Stack

* **Backend:** Node.js, Express.js
* **Database:** PostgreSQL
* **Node.js Modules:**
    * `pg`: PostgreSQL client for Node.js
    * `express`: Web framework
    * `dotenv`: For managing environment variables
    * `express-validator`: For request validation
    * `cors`: For enabling Cross-Origin Resource Sharing
    * `morgan`: HTTP request logger
    * `crypto`: For generating SHA-256 hashes
* **Development:** `nodemon` for automatic server restarts

---

## Prerequisites

* Node.js (v18 or higher recommended, as required by Express v5 dependencies)
* NPM (comes with Node.js)
* A PostgreSQL database

---

## Installation & Setup

1.  **Clone the repository:**
    ```bash
    git clone [https://github.com/KOSPLAY01/HNG-TASK-1.git](https://github.com/KOSPLAY01/HNG-TASK-1.git)
    cd HNG-TASK-1
    ```

2.  **Install dependencies:**
    ```bash
    npm install
    ```

3.  **Set up Environment Variables:**
    Create a `.env` file in the root of the project. It must contain the port for the server and the connection string for your PostgreSQL database.

    ```ini
    PORT=3000
    DATABASE_URL='postgresql://user:password@host:port/database?sslmode=require'
    ```
    (You can use the `DATABASE_URL` provided in the `.env` file if you have access to it.)

4.  **Database Schema:**
    This project requires a `strings` table in your PostgreSQL database. The server code expects this table to exist. You can create it using the following SQL command:

    ```sql
    CREATE TABLE IF NOT EXISTS strings (
      id TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      length INTEGER NOT NULL,
      is_palindrome BOOLEAN NOT NULL,
      unique_characters INTEGER NOT NULL,
      word_count INTEGER NOT NULL,
      sha256_hash TEXT NOT NULL,
      character_frequency_map JSONB NOT NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );
    ```
    *This schema is inferred from the `INSERT` and `SELECT` queries in `server.js`.*

---

## Running the Application

To start the server in development mode (which uses `nodemon` to watch for file changes), run:

```bash
npm start
```

## API DOCS 

Postman API Documentation Link 
`https://documenter.getpostman.com/view/41544053/2sB3QRmmbE`















