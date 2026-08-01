// puzzle.js
//
// Fetches today's puzzle from the Supabase database.
//
// This file used to hold the puzzles themselves, hardcoded in a PUZZLES array.
// Now the puzzles live in a Postgres database at Supabase, and this file's only
// job is to go get the right one. (The old hardcoded puzzles are still in the
// git history if we ever want them back.)
//
// HOW TO ADD A NEW PUZZLE (it's no longer a code change):
//   Add a row to the `puzzles` table in the Supabase dashboard — one row per
//   day, with a puzzle_date, a words array, and a clues array. The live site
//   picks it up automatically; no deploy needed.

// ---------- Connection details ----------
// These two values tell the browser WHERE to send its request and WHICH project
// it belongs to.
//
// The anon key is deliberately public. It is an identifier, not a password: it
// grants exactly what the database's Row Level Security (RLS) policies allow,
// and our only policy permits reading the puzzles table. It cannot insert,
// update, or delete anything. The service_role key is the dangerous one — it
// bypasses RLS entirely — and it must never appear in front-end code or in
// this repository.
const SUPABASE_URL = 'https://dhgadgbqfxyzfgggitrt.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRoZ2FkZ2JxZnh5emZnZ2dpdHJ0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODIyNTc2MTAsImV4cCI6MjA5NzgzMzYxMH0.efkf0TBjMz-tKQjnX7fjt30-_dGPLiocj0jhrGPEfnQ';

// Today's date as "YYYY-MM-DD", which is the format the database stores.
//
// We build this from the PLAYER'S local clock, not the server's. That matters:
// the database runs on UTC, so asking it for "today" would roll over to the
// next day in the evening for anyone in the Americas. Asking for a specific
// date we computed locally sidesteps the whole timezone problem.
function todaysDateString() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0'); // getMonth() is 0-based
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// Fetch the puzzle for today.
//
// Returns a promise for a { words, clues } object — the same shape game.js has
// always expected. Throws an Error (with a player-readable message) if anything
// goes wrong, so the caller can show a proper error screen.
async function loadTodaysPuzzle() {
  const date = todaysDateString();

  // The request URL is a query written as a web address. It's the direct
  // equivalent of this SQL:
  //   select words, clues from puzzles where puzzle_date = '<date>';
  //     /rest/v1/puzzles        → the table
  //     ?puzzle_date=eq.<date>  → the WHERE filter ("eq." means equals)
  //     &select=words,clues     → which columns to return
  const url = `${SUPABASE_URL}/rest/v1/puzzles`
    + `?puzzle_date=eq.${date}`
    + `&select=words,clues`;

  // fetch() is the browser's built-in way to make an HTTP request. The `apikey`
  // header is what identifies our project; without it the request is rejected.
  // `await` pauses here until the response comes back over the network.
  //
  // fetch() only throws when the request can't be made AT ALL — no wifi, DNS
  // failure, server unreachable. Its own message ("Failed to fetch") is
  // developer jargon, so we translate it into something a player can act on.
  let response;
  try {
    response = await fetch(url, {
      headers: { apikey: SUPABASE_ANON_KEY }
    });
  } catch (networkError) {
    throw new Error('You appear to be offline. Check your connection and try again.');
  }

  // response.ok is true for success statuses (200-299). Anything else means the
  // server understood us but refused or failed — a bad key, a missing table, an
  // outage. (A total network failure doesn't land here at all; fetch() throws.)
  if (!response.ok) {
    throw new Error(`The puzzle server responded with an error (${response.status}).`);
  }

  // The response body is JSON — a LIST of matching rows, because a filter could
  // in principle match several. We asked for one specific date, so we expect
  // either zero rows or one.
  const rows = await response.json();

  if (rows.length === 0) {
    throw new Error(`There's no puzzle for ${date} yet.`);
  }

  const puzzle = { words: rows[0].words, clues: rows[0].clues };

  // Now that the data comes from outside our code, we can't assume it's
  // well-formed — a typo when entering a row shouldn't produce a silently
  // broken game. A quick sanity check turns bad data into a clear message.
  if (!Array.isArray(puzzle.words) || !Array.isArray(puzzle.clues)
      || puzzle.words.length === 0
      || puzzle.words.length !== puzzle.clues.length) {
    throw new Error(`The puzzle for ${date} looks malformed.`);
  }

  return puzzle;
}

// Hand the function to the rest of the app. game.js calls this on startup.
window.loadTodaysPuzzle = loadTodaysPuzzle;
