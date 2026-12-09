import {
  Alfa_Slab_One,
  Anton,
  Bangers,
  Bebas_Neue,
  Black_Ops_One,
  Cinzel,
  Cormorant,
  Creepster,
  Fredoka,
  IBM_Plex_Mono,
  Monoton,
  Orbitron,
  Playfair_Display,
  Rye,
  Special_Elite,
} from "next/font/google";

// One display font per genre for the onboarding genre cards. 15 families, one weight each, shared where genres
// are alike (Drama and Romance, Animation and Family, Crime and Mystery). preload: false: the files load only
// when a card is drawn, so no other page pays for them. The fallbacks keep each card readable while they load.

// next/font needs literal options in every call, so they are written out each time.
const bebas = Bebas_Neue({ subsets: ["latin"], preload: false, display: "swap", weight: "400", fallback: ["Impact", "sans-serif"] });
const alfaSlab = Alfa_Slab_One({ subsets: ["latin"], preload: false, display: "swap", weight: "400", fallback: ["Georgia", "serif"] });
const fredoka = Fredoka({ subsets: ["latin"], preload: false, display: "swap", weight: "600", fallback: ["sans-serif"] });
const bangers = Bangers({ subsets: ["latin"], preload: false, display: "swap", weight: "400", fallback: ["Impact", "sans-serif"] });
const specialElite = Special_Elite({ subsets: ["latin"], preload: false, display: "swap", weight: "400", fallback: ["Courier New", "monospace"] });
const plexMono = IBM_Plex_Mono({ subsets: ["latin"], preload: false, display: "swap", weight: "600", fallback: ["monospace"] });
const playfair = Playfair_Display({ subsets: ["latin"], preload: false, display: "swap", weight: "700", style: ["normal", "italic"], fallback: ["Georgia", "serif"] });
const cinzel = Cinzel({ subsets: ["latin"], preload: false, display: "swap", weight: "700", fallback: ["Georgia", "serif"] });
const cormorant = Cormorant({ subsets: ["latin"], preload: false, display: "swap", weight: "700", fallback: ["Georgia", "serif"] });
const creepster = Creepster({ subsets: ["latin"], preload: false, display: "swap", weight: "400", fallback: ["Impact", "fantasy"] });
const monoton = Monoton({ subsets: ["latin"], preload: false, display: "swap", weight: "400", fallback: ["sans-serif"] });
const orbitron = Orbitron({ subsets: ["latin"], preload: false, display: "swap", weight: "700", fallback: ["sans-serif"] });
const anton = Anton({ subsets: ["latin"], preload: false, display: "swap", weight: "400", fallback: ["Impact", "sans-serif"] });
const blackOps = Black_Ops_One({ subsets: ["latin"], preload: false, display: "swap", weight: "400", fallback: ["Impact", "sans-serif"] });
const rye = Rye({ subsets: ["latin"], preload: false, display: "swap", weight: "400", fallback: ["Georgia", "serif"] });

// Class names for each genre's title: the font plus a size and spacing tuned so the longest names fit a card.
// Keys are the names GET /api/genres returns.
const GENRE_TYPE: Record<string, string> = {
  Action: `${bebas.className} text-[34px] tracking-wide`,
  Adventure: `${alfaSlab.className} text-[22px]`,
  Animation: `${fredoka.className} text-[27px]`,
  Comedy: `${bangers.className} text-[31px] tracking-wider`,
  Crime: `${specialElite.className} text-[26px]`,
  Documentary: `${plexMono.className} text-[18px] tracking-tight`,
  Drama: `${playfair.className} not-italic text-[28px]`,
  Family: `${fredoka.className} text-[27px]`,
  Fantasy: `${cinzel.className} text-[23px] tracking-wide`,
  History: `${cormorant.className} text-[30px]`,
  Horror: `${creepster.className} text-[33px] tracking-wide`,
  Music: `${monoton.className} text-[23px]`,
  Mystery: `${specialElite.className} text-[26px]`,
  Romance: `${playfair.className} italic text-[28px]`,
  "Sci-fi": `${orbitron.className} text-[22px] tracking-wider`,
  Thriller: `${anton.className} text-[29px] tracking-wide`,
  War: `${blackOps.className} text-[27px]`,
  Western: `${rye.className} text-[22px]`,
};

export const genreType = (name: string) => GENRE_TYPE[name] ?? "text-2xl font-bold";
