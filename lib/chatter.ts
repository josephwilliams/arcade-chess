import { missionById, type Battle } from "@/shared/story";
import { isProfane, PROFANE_BOTS } from "./profanity";

type Taunts = Battle["taunts"];
type Moment = keyof Taunts;

/** What the ordinary bots say. Bosses bring their own lines. */
const BOTS: Record<string, Record<Moment, string[]>> = {
  "Tin Can": {
    start: ["Beep! Please be nice to me.", "I had oil for breakfast!", "Which one is the horse again?"],
    ouch: ["Oh no, I needed that!", "My warranty doesn't cover this.", "Owie. Beep."],
    gloat: ["Did... did I do good?", "I'm helping!", "Wait, that worked?!"],
    capture: ["Mine now! Sorry! Not sorry!", "Yoink.", "Nom."],
    won: ["I WON?! Somebody call my mom!", "Best day of my warranty!"],
    lost: ["Good game! I'm rusting on the inside.", "I'll practice on the toaster."],
  },
  "Circuit Breaker": {
    start: ["Let's see what trips first.", "I've got 1.21 gigawatts of sass.", "You bring snacks? You'll be here a while."],
    ouch: ["Lucky spark.", "That one's going on your power bill.", "Okay. OKAY."],
    gloat: ["Bzzt! Wrong!", "You want to phone a friend?", "I felt that from here."],
    capture: ["Disconnected.", "Cut the red wire? Don't mind if I do.", "Snip."],
    won: ["Lights out.", "Somebody check the fuse. And your ego."],
    lost: ["Fine. Who touched my switch?", "Rebooting. Don't go anywhere."],
  },
  "The Mainframe": {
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
  const lines = (bots[name] ?? bots["Tin Can"])[moment];
  return lines[Math.floor(Math.random() * lines.length)];
}
