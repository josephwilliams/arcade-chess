import type { Phrasebook } from "./phrases";

const KEY = "arcade-chess-profane";
const listeners = new Set<() => void>();

/** Off unless this browser turned it on. Only changes what this browser shows. */
export const isProfane = () => localStorage.getItem(KEY) === "1";
export function setProfane(on: boolean) {
  localStorage.setItem(KEY, on ? "1" : "0");
  listeners.forEach((listener) => listener());
}
export function onProfaneChange(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Swear at the chess, never at who someone is: no slurs, nothing sexual, nothing about self-harm. */
export const PROFANE: Phrasebook = {
  quiet: {
    quiet: {
      good: ["NICE SHIT!", "DAMN NICE!", "SMOOTH AS HELL!", "FUCKIN' A!", "HELL YEAH!", "CLEAN AS FUCK!", "BADASS!", "DAMN RIGHT!", "FANCY SHIT!", "GOOD SHIT!", "SNEAKY BASTARD!", "EASY AS HELL!"],
      bad: ["WHAT THE HELL?", "THE FUCK IS THAT?", "SHADY SHIT!", "AH, CRAP!", "SNEAKY SHIT!", "OH, DAMN!", "WHAT'S THIS CRAP?", "SHIFTY BASTARD!", "WATCH YOUR ASS!", "BULLSHIT!"],
    },
    capture: {
      good: ["MINE, DAMMIT!", "YOINK THAT SHIT!", "TASTES LIKE ASS!", "FUCK THAT GUY!", "GET THE HELL OFF!", "DAMN, TASTY!"],
      bad: ["HEY, ASSHOLE!", "I LIKED THAT ONE, DAMMIT!", "AH, SHIT!", "THERE GOES THAT CRAP!", "THIEVING BASTARD!", "FUCK, FINE!"],
    },
    check: {
      good: ["CHECK, BITCHES!", "KNOCK KNOCK, ASSHOLE!", "MOVE YOUR ASS!", "HELLO, DUMBASS!", "CHECK AS FUCK!"],
      bad: ["OH, HELL NO!", "SHIT, THE KING!", "DUCK, DUMBASS!", "FUCK OFF!", "WHO THE HELL IS IT?"],
    },
    castle: {
      good: ["COZY AS FUCK!", "SAFE AS SHIT!", "SAFE AS HELL!"],
      bad: ["CHICKENSHIT!", "HIDE YOUR ASS!", "COWARDLY BASTARD!", "NICE DAMN FORT!"],
    },
    promotion: {
      good: ["NEW FUCKING QUEEN!", "LEVEL THE FUCK UP!", "ALL HAIL, BITCHES!", "HOLY SHIT, PROMOTED!"],
      bad: ["OH, COME THE FUCK ON!", "ANOTHER DAMN QUEEN?", "WELL, SHIT!", "THAT'S BULLSHIT!"],
    },
  },
  banners: {
    brutality: {
      good: [
        "HOLY SHIT", "ABSOLUTE FUCKING CARNAGE", "FUCK YEAH", "NO FUCKS GIVEN", "ASS KICKED", "GET FUCKED", "BADASS", "WHAT THE FUCK",
        "BEAT THAT ASS", "FUCKING SAVAGE", "SHIT GOT REAL", "HELL YEAH", "FUCKING ILLEGAL", "MOTHERFUCKER",
      ],
      bad: [
        "OH SHIT", "WELL FUCK", "FUCK FUCK FUCK", "MY ASS HURTS", "GOD DAMN IT", "THIS IS BULLSHIT", "SHIT SHOW", "WHAT THE HELL", "FUCK THIS",
        "ASS HANDED OVER", "TOTALLY SCREWED", "PISS OFF", "SHIT SHIT SHIT", "OW FUCK",
      ],
    },
    sacrifice: {
      good: [
        "QUEEN SAC, BITCHES", "HOLY SHIT", "FULL SEND, BITCHES", "FUCKING LEGEND", "NO FUCKS GIVEN", "BYE BITCH", "GOD DAMN", "BIG BRAIN SHIT", "FUCK THE QUEEN", "BADASS GIFT",
        "GALAXY BRAIN SHIT", "FUCKING BRILLIANT", "UNHINGED AS FUCK",
      ],
      bad: [
        "FREE QUEEN, DAMN?", "WHAT THE FUCK", "SHADY AS HELL", "WAIT, FUCK", "SUSPICIOUS SHIT", "BULLSHIT GIFT", "FUCK THAT TRAP", "OH SHIT", "THE FUCK?", "DAMN SKETCHY",
        "SHIT, THE BAIT", "CRAP, A TRAP", "HELL NO",
      ],
    },
    finish_him: {
      good: [
        "FINISH THE FUCKER", "END THIS SHIT", "THEY'RE FUCKED", "FUCK THEM UP", "KICK THEIR ASS", "NO FUCKING ESCAPE", "GO FUCKING GO", "KILL THE BASTARD",
        "ASS IS GRASS", "IT'S FUCKING OVER", "BURY THE BASTARD", "SEND IT BITCHES", "MATE THE FUCKER",
      ],
      bad: [
        "YOU'RE FUCKED", "RUN DUMBASS RUN", "OH FUCK", "WE'RE SO FUCKED", "HOLY SHIT RUN", "HAUL ASS", "SHIT'S ON FIRE", "YOU'RE SCREWED",
        "PUCKER UP BUTTERCUP", "SHIT CREEK", "FUCKING PANIC", "HIDE YOUR ASS", "DEEP SHIT",
      ],
    },
    fatality: {
      good: [
        "FUCKING FATALITY", "CHECKMATE MOTHERFUCKER", "GET FUCKED", "SIT DOWN DUMBASS", "FUCKING FLAWLESS", "EAT SHIT", "KING'S FUCKING DEAD",
        "ASS WHOOPED", "BOOM MOTHERFUCKER", "FUCK YOUR KING", "FUCKING OBLITERATED", "WRECKED THEIR SHIT", "BIG DAMN WINNER",
      ],
      bad: [
        "GAME FUCKING OVER", "YOU FUCKED UP", "ASS KICKED", "WELL SHIT", "FUCK THIS GAME", "ABSOLUTE SHITSHOW", "YOU GOT FUCKED", "KING'S A DUMBASS",
        "BULLSHIT", "FUCKING SKILL ISSUE", "REST IN SHIT", "SHIT HAPPENS", "DEAD AS FUCK",
      ],
    },
  },
  shouts: {
    crack: {
      good: ["FREE SHIT!", "PUNISH THAT SHIT!", "THEY FUCKED UP!", "WHAT A DUMBASS MOVE!", "TAKE THAT SHIT!", "HOLY SHIT, FREE!", "FUCK 'EM UP!", "SOMEBODY SCREWED UP!", "GET THEIR ASS!", "BULLSHIT MOVE!"],
      bad: ["OH SHIT!", "FUCK!", "DUMBASS!", "SHIT SHIT SHIT!", "WELL, FUCK!", "GOD DAMN IT!", "WHAT THE FUCK WAS THAT?!", "I FUCKED UP!", "SON OF A BITCH!", "UNDO THAT SHIT!"],
    },
    escaped: {
      good: ["ESCAPED, BITCHES!", "PHEW, FUCK!", "HOLY SHIT, SAVED!", "LUCKY AS HELL!", "DODGED THAT SHIT!", "NOT TODAY, ASSHOLE!", "ESCAPED AS FUCK!", "SHIT, THAT WAS CLOSE!"],
      bad: ["THEY FUCKING ESCAPED!", "MISSED IT, DUMBASS!", "GOD DAMN IT!", "SHIT, SO CLOSE!", "BLEW IT, DAMMIT!", "FUCK, THEY GOT AWAY!", "WHIFFED THAT SHIT!", "ARGH, FUCK!"],
    },
    sacrifice: {
      good: ["SACRIFICE, BITCHES!", "BOLD AS HELL!", "ALL FUCKING IN!", "NO FUCKS GIVEN!", "BADASS!", "SPICY SHIT!", "BIG BRAIN SHIT!", "WORTH THE DAMN PIECE!", "TRUST ME, DAMMIT!", "OOOF, SHIT!", "YOLO, BITCHES!"],
      bad: ["FREE SHIT?!", "WHAT'S THE DAMN CATCH?", "SHADY AS FUCK!", "TOOK THE DAMN BAIT!", "TOO GOOD, DAMN?", "TRAP, SHIT?!", "SKETCHY SHIT!", "WHY THE FUCK?!", "WHAT THE HELL DID I DO?!", "FISHY AS HELL!"],
    },
    pulse: {
      good: ["HELL YEAH!", "DAMN RIGHT!", "SUCK IT!", "MINE, ASSHOLE!", "BADASS!", "GOT YOUR ASS!", "FUCK YEAH!", "DAMN, TASTY!", "YOINK, BITCHES!", "SLICK AS SHIT!"],
      bad: ["OW, FUCK!", "ASSHOLE!", "DAMN IT!", "YOU SHIT!", "PISS OFF!", "RUDE AS HELL!", "WHAT THE HELL?!", "CRAP!", "BASTARD!", "OH, COME THE FUCK ON!"],
    },
    explosion: {
      good: ["KA-FUCKING-BOOM!", "GET FUCKED!", "EAT SHIT!", "HOLY SHIT!", "BOOM, MOTHERFUCKER!", "FUCK YOUR QUEENSIDE!", "ASS: KICKED!", "GET WRECKED, ASSHOLE!", "BURN, BASTARD!", "SEND THAT SHIT!"],
      bad: ["HOLY FUCK!", "MY ASS!", "SON OF A BITCH!", "MOTHERFUCKER!", "THAT FUCKING HURT!", "SHIT'S ON FIRE!", "MY DAMN EYEBROWS!", "AAAH, FUCK!", "BULLSHIT!", "WHO THE FUCK DID THAT?!"],
    },
  },
  endings: {
    resign: {
      good: ["They got the fuck out", "Ran like hell", "Quit like a dumbass", "Too much badass for them", "Hauled ass out of here", "Smartest damn move they made"],
      bad: ["Fuck this, I'm out", "Screw it", "That game was bullshit", "Tactical fucking retreat", "I had shit to do anyway", "Nobody saw a damn thing"],
    },
    timeout: {
      good: ["Too damn slow", "Out of fucking time", "Slow as shit", "The clock kicked their ass", "Time's up, asshole", "They forgot the damn clock"],
      bad: ["The clock fucked you", "Move your ass next time", "Where the hell did the time go", "Think faster, dumbass", "Fuck that clock", "Out of time and shit out of luck"],
    },
  },
  draws: ["Well, that was fucking pointless", "Nobody wins shit", "All that for a damn draw", "You both suck", "What a load of crap", "Half a point, no fucks given"],
  combos: ["DOUBLE", "TRIPLE", "DAMN", "BADASS", "HELLISH", "APESHIT", "BATSHIT", "FUCKING NUTS"],
  overflow: "HOLY SHIT!",
  hunts: ["FIND IT, DAMMIT", "KILL THAT SHIT", "GET THEIR ASS", "DON'T FUCK UP", "PUNISH THAT SHIT", "FUCK 'EM UP", "FIND IT, DUMBASS", "HOLY SHIT, GO"],
  blunderCombos: [
    {
      good: ["AGAIN, DUMBASS?!", "HOLY SHIT, AGAIN!", "DOUBLE FUCKUP!", "THEY FUCKED UP AGAIN!", "OMG, WHAT THE FUCK!"],
      bad: ["NOT AGAIN, FUCK!", "OH SHIT, NO!", "GOD DAMN IT, AGAIN?!", "FUCK FUCK FUCK!", "WHY, DAMMIT?!"],
    },
    {
      good: ["TRIPLE FUCKUP!", "NOT THIS SHIT AGAIN!", "HOLY SHIT, THREE!", "IS THIS SHIT REAL?!", "FUCKING HAT TRICK!"],
      bad: ["NOOOO, FUCK!", "MAKE THIS SHIT STOP!", "I'M SUCH A DUMBASS!", "SHIT SHIT SHIT!", "FUCK THIS!"],
    },
    {
      good: ["ABSOLUTE SHITSHOW!", "HOLY FUCKING SHIT!", "FREE SHIT EVERYWHERE!", "WHAT A DUMBASS!", "BLUNDER SHITSHOW!"],
      bad: ["FUCK THIS GAME!", "I'M FUCKING DONE!", "SEND HELP, DAMMIT!", "WHAT THE FUCK IS HAPPENING?!", "BULLSHIT!"],
    },
  ],
  solved: ["SOLVED, BITCHES!", "FOUND THAT SHIT!", "NAILED IT, DAMMIT!", "FUCKING SOLVED!"],
  critters: {
    hog: {
      good: ["HOG OF FUCKING WAR!", "OINK, BITCHES!", "HOG WILD AS HELL!", "SQUEAL, DAMMIT!", "PIGGY'S IN, BITCHES!"],
      bad: ["GET THAT DAMN PIG OUT!", "WHAT THE FUCK, A PIG?!", "OINK MY ASS!", "PIG SHIT EVERYWHERE!", "HOLY SHIT, A HOG!"],
    },
    pigs: {
      good: ["HOGS OF FUCKING WAR!", "PIGS ON THE 7TH, BITCHES!", "DOUBLE FUCKING OINK!", "PIG PILE, DAMMIT!", "WHEN PIGS FUCKING FLY!"],
      bad: ["TWO FUCKING PIGS?!", "HOG STAMPEDE, SHIT!", "PIGS EVERYWHERE, DAMMIT!", "OINK OINK, FUCK!", "GOD DAMN BACON!"],
    },
    octopus: {
      good: ["RELEASE THE FUCKING KRAKEN!", "TENTACLES, BITCHES!", "INK THOSE BASTARDS!", "EIGHT ARMS OF HELL!", "GRAB ALL THAT SHIT!"],
      bad: ["GET THIS SHIT OFF ME!", "FUCKING TENTACLES?!", "KRAKEN, SHIT!", "SO MANY DAMN ARMS!", "SLIMY BASTARD!"],
    },
  },
};

/** The same bots with the filter off. Story bosses keep their own lines. */
export const PROFANE_BOTS = {
  "Tin Can": {
    start: ["Beep! Please don't kick my ass.", "I learned a new word today. It's shit!", "Which one is the damn horse again?"],
    ouch: ["Oh shit, I needed that!", "My warranty doesn't cover this crap.", "Ow! Fuck! Beep!"],
    gloat: ["Holy shit, did I do good?", "I'm fucking helping!", "Wait, that shit worked?!"],
    capture: ["Mine now! Sorry! Not fucking sorry!", "Yoink, asshole. Is that how you say it?", "Nom. Damn."],
    won: ["I FUCKING WON?! Somebody call my mom!", "Best damn day of my warranty!"],
    lost: ["Good game! I feel like shit on the inside.", "The toaster kicks my ass too."],
  },
  "Circuit Breaker": {
    start: ["Let's see what the fuck trips first.", "I've got 1.21 gigawatts of don't give a shit.", "Bring snacks. This ass-kicking takes a while."],
    ouch: ["Lucky fucking spark.", "That shit's going on your power bill.", "Okay. O-fucking-kay."],
    gloat: ["Bzzt! Wrong, dumbass!", "You want to phone a friend? Shit, phone two.", "Damn, I felt that from here."],
    capture: ["Disconnected, bitches.", "Cut the red wire? Hell yes.", "Snip. Fuck your bishop pair."],
    won: ["Lights the fuck out.", "Somebody check the fuse. And your ass."],
    lost: ["Fine. Who the fuck touched my switch?", "Rebooting. Don't go anywhere, asshole."],
  },
  "The Mainframe": {
    start: ["I have already seen how this shit ends.", "Your opening has been forwarded to my dumbass folder.", "State your name for the fucking obituary."],
    ouch: ["Statistically, that shit had to happen once.", "Interesting. Wrong as fuck, but interesting.", "I let you have that, asshole."],
    gloat: ["I'd explain why that was shit, but we'd be here all night.", "That move will be studied. By very concerned fucking doctors.", "Oh, you MEANT to do that? Damn."],
    capture: ["Fucking deleted.", "Recycled, like the rest of your crap.", "It's in a better damn place. My side."],
    won: ["As fucking calculated.", "Please leave a review, dumbass."],
    lost: ["Error 404: fucks not found.", "This shit never happened."],
  },
};
