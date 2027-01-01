/** Usernames are what Clerk allows: letters, numbers, `_` and `-`. Anything goes apart from slurs. */
export const USERNAME = { min: 4, max: 20 };

/** Look-alike characters people use to sneak a word past a filter. */
const LOOKALIKES: Record<string, string> = { "0": "o", "1": "i", "!": "i", "|": "i", "3": "e", "4": "a", "@": "a", "5": "s", $: "s", "7": "t", "9": "g", "6": "g", "8": "b", "2": "z" };

/** Slurs, matched after look-alikes are swapped and everything but letters is dropped, so "n_1-g g3r" is caught. Letters may repeat. */
const ANYWHERE = [
  /n+i+g+g+/, // and every spelling built on it
  /f+a+g+g+o+t+/,
  /f+a+g+g+(?:y+|i+e+)/,
  /k+i+k+e+/,
  /c+h+i+n+k+/,
  /w+e+t+b+a+c+k+/,
  /t+r+a+n+n+(?:y+|i+e+)/,
  /r+e+t+a+r+d+/,
  /g+o+o+k+/,
  /b+e+a+n+e+r+/,
  /d+y+k+e+/,
  /r+a+g+h+e+a+d+/,
  /t+o+w+e+l+h+e+a+d+/,
  /j+i+g+a+b+o+o+/,
  /p+o+r+c+h+m+o+n+k+e+y+/,
  /h+i+t+l+e+r+/,
  /f+a+g+s*$/,
];
/** Short ones hide inside innocent words ("fagin", "spice"), so they only count as a whole word between _ and -. */
const WHOLE = [/^f+a+g+s*$/, /^s+p+i+c+k*s*$/, /^k+y+k+e+s*$/, /^n+i+g+(?:a+h*|e+r+)?s*$/, /^c+o+o+n+s*$/];

/** Folds a name down to plain lowercase letters, as a filter would read it. */
export function fold(name: string): string {
  return [...name.toLowerCase()].map((char) => LOOKALIKES[char] ?? char).join("").replace(/[^a-z]/g, "");
}

/** What's wrong with a username, in words for the player, or null if it's fine. */
export function usernameProblem(name: string): string | null {
  if (name.length < USERNAME.min || name.length > USERNAME.max) return `Usernames are ${USERNAME.min} to ${USERNAME.max} characters long.`;
  if (!/^[A-Za-z0-9_-]+$/.test(name)) return "Use letters, numbers, _ and - only.";
  if (!/[A-Za-z]/.test(name)) return "Use at least one letter.";
  const folded = fold(name);
  const words = name.split(/[_-]+/).map(fold);
  if (ANYWHERE.some((slur) => slur.test(folded)) || words.some((word) => WHOLE.some((slur) => slur.test(word)))) return "That username isn't allowed. Pick another.";
  return null;
}
