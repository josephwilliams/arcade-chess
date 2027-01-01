import assert from "node:assert/strict";
import { test } from "node:test";
import { usernameProblem } from "./usernames";

test("slurs are refused however they're spelled", () => {
  for (const name of ["nigger", "N1GG3R", "n_i-g_g_a", "niiiggaaa", "xXniggerXx", "faggot", "f4gg0t", "fag", "fags_lol", "lol_fag", "kike", "tranny", "r3tard", "chinks", "spic", "fag_lol", "nig-ga", "Hitler88"]) {
    assert.notEqual(usernameProblem(name), null, name);
  }
});

test("ordinary names pass, including ones that contain a slur's letters by chance", () => {
  for (const name of ["magnus", "knight_rider", "Nightowl", "spicy_pawn", "raccoon_king", "Shakespeare", "fagin_x", "bigger_fish", "coonhound_fan"]) {
    assert.equal(usernameProblem(name), null, name);
  }
});

test("usernames are 4 to 20 letters, numbers, _ and -, with a letter somewhere, as Clerk wants", () => {
  assert.equal(usernameProblem("abc"), "Usernames are 4 to 20 characters long.");
  assert.equal(usernameProblem("a".repeat(21)), "Usernames are 4 to 20 characters long.");
  assert.equal(usernameProblem("1234"), "Use at least one letter.");
  assert.equal(usernameProblem("has space"), "Use letters, numbers, _ and - only.");
  assert.equal(usernameProblem("pawn-storm_9"), null);
});
