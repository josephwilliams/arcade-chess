import { missionById, type Battle } from "@/shared/story";
import { isProfane, PROFANE_BOTS } from "./profanity";

type Taunts = Battle["taunts"];
type Moment = keyof Taunts;

/** What the ordinary bots say. Bosses bring their own lines. */
export const BOTS: Record<string, Record<Moment, string[]>> = {
  Rookie: {
    start: ["First game! Be gentle.", "Which one is the horse again?", "I read half a chess book. The first half."],
    ouch: ["Oh no, I was using that!", "Is there an undo button? There's an undo button, right?", "Owie."],
    gloat: ["Did... did I do good?", "I'm helping!", "Wait, that worked?!"],
    capture: ["Mine now! Sorry! Not sorry!", "Yoink.", "Nom."],
    won: ["I WON?! Somebody screenshot that!", "Best day of my whole career! It's one day long!"],
    lost: ["Good game! I'm going to go practise on my cat.", "Next time. Probably. Maybe."],
  },
  Pro: {
    start: ["Warm-up game. Don't take it personally.", "I've got a tournament later, so let's be quick.", "Insert coin. Lose coin."],
    ouch: ["Lucky.", "That one's going in your highlight reel. Enjoy it.", "Okay. OKAY."],
    gloat: ["Textbook. Well, my textbook.", "Want a hint? No? Fair.", "I felt that from here."],
    capture: ["Thanks for the donation.", "I'll take that.", "Snip."],
    won: ["GG. Easy. I mean, good game.", "That's going in my highlight reel."],
    lost: ["Fine. My hand slipped.", "Lag. Definitely lag."],
  },
  Boss: {
    start: ["I have already seen how this ends.", "Your opening has been forwarded to my comedy folder.", "State your name for the obituary."],
    ouch: ["Statistically, that had to happen once.", "Interesting. Wrong, but interesting.", "I let you have that."],
    gloat: ["I'd explain why that was bad, but we'd be here all night.", "That move will be studied. By doctors.", "Oh, you MEANT to do that?"],
    capture: ["Deleted.", "Recycled.", "It's in a better place. My side."],
    won: ["As calculated.", "Please leave a review."],
    lost: ["Error 404: excuse not found.", "This game never happened."],
  },
};

export function lineFor(mission: string | null, name: string, moment: Moment): string {
  const boss = mission && missionById(mission)?.battle?.taunts[moment];
  if (boss) return boss;
  const bots: typeof BOTS = isProfane() ? PROFANE_BOTS : BOTS;
  const lines = (bots[name] ?? bots.Rookie)[moment];
  return lines[Math.floor(Math.random() * lines.length)];
}
