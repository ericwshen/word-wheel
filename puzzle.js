// puzzle.js
//
// HOW TO SWITCH PUZZLES:
//   Change PUZZLE_INDEX below to any number 0-5, then refresh the browser.
//     0 = Original (yell → leech → headline → ending → groggy → yesterday)
//     1 = Beach Season  (summer → rush → hedgehog → gorgeous → swift → ties)
//     2 = Detour        (detour → rainfall → latitude → epic → charming → gold)
//     3 = Milkshake     (milkshake → early → yodel → lentils → sleeping → glam)
//     4 = Zoo           (penguin → newt → tiger → rhino → octopus → sheep)
//     5 = Ocean         (ocean → neutral → lemonade → energy → youth → halo)
//
// HOW TO ADD A NEW PUZZLE:
//   Append another `{ words: [...], clues: [...] }` block to the PUZZLES array
//   below. Rules for a valid Word Wheel puzzle:
//     - Exactly 6 words and 6 clues. clues[i] corresponds to words[i].
//     - The last letter of words[i] must equal the first letter of words[i+1].
//     - The last letter of words[5] must equal the first letter of words[0]
//       (so the wheel closes).
//     - Words can be any length >= 2 — 4 to 9 letters works best on phones;
//       longer words make the boxes too narrow.

const PUZZLE_INDEX = 5;  // ← change this number to play a different puzzle

const PUZZLES = [
  // 0 — Original
  {
    words: ["yell", "leech", "headline", "ending", "groggy", "yesterday"],
    clues: [
      "Shout",
      "Parasite",
      "Article topper",
      "Subject of a \"spoiler alert\"",
      "Operating on little sleep, say",
      "Opposite of tomorrow"
    ]
  },

  // 1 — Beach Season
  {
    words: ["summer", "rush", "hedgehog", "gorgeous", "swift", "ties"],
    clues: [
      "Beach season",
      "Sorority recruitment period",
      "Sonic, of video game fame",
      "Drop-dead stunning",
      "Pop star Taylor",
      "Common Father's Day gifts"
    ]
  },

  // 2 — Detour
  {
    words: ["detour", "rainfall", "latitude", "epic", "charming", "gold"],
    clues: [
      "Roadwork redirection",
      "What an umbrella defends against",
      "Equator measurement",
      "Sweeping in scale, like a Marvel movie",
      "Like Prince ___ in fairy tales",
      "First-place Olympic medal"
    ]
  },

  // 3 — Milkshake
  {
    words: ["milkshake", "early", "yodel", "lentils", "sleeping", "glam"],
    clues: [
      "Diner dessert drink",
      "Bird that catches the worm",
      "Swiss mountain call",
      "Tiny legumes used in dal",
      "Like Disney's Beauty",
      "Sparkly, in fashion"
    ]
  },

  // 4 — Zoo (themed)
  {
    words: ["penguin", "newt", "tiger", "rhino", "octopus", "sheep"],
    clues: [
      "Tuxedo-colored Antarctic bird",
      "Pond-dwelling salamander cousin",
      "Striped jungle cat",
      "Horned African heavyweight",
      "Eight-armed sea creature",
      "Wool source"
    ]
  },

  // 5 — Ocean
  {
    words: ["ocean", "neutral", "lemonade", "energy", "youth", "halo"],
    clues: [
      "Atlantic or Pacific",
      "Like Switzerland in WWII",
      "What you make when life gives you lemons",
      "What caffeine provides",
      "Childhood and teen years",
      "Angel's circular headwear"
    ]
  }
];

window.PUZZLE = PUZZLES[PUZZLE_INDEX];
