// Usual positions for each champion. Data Dragon has no position data, so we keep our own table.
// The first listed position of a champion is its main one. Keys are Data Dragon ids.

export type Role = "top" | "jungle" | "mid" | "bot" | "support";

export const ROLES: Role[] = ["top", "jungle", "mid", "bot", "support"];

export const ROLE_NAMES: Record<Role, string> = {
  top: "Верхняя линия",
  jungle: "Лес",
  mid: "Средняя линия",
  bot: "Нижняя линия (стрелок)",
  support: "Поддержка",
};

export const ROLE_SHORT: Record<Role, string> = {
  top: "Топ",
  jungle: "Лес",
  mid: "Мид",
  bot: "Бот",
  support: "Саппорт",
};

// Main role first, then other common roles. Order of champions inside a line does not matter.
const TABLE: Record<string, string> = {
  Aatrox: "top", Ahri: "mid", Akali: "mid top", Akshan: "mid top", Alistar: "support", Ambessa: "top jungle",
  Amumu: "jungle support", Anivia: "mid", Annie: "mid support", Aphelios: "bot", Ashe: "bot support",
  AurelionSol: "mid", Aurora: "mid top", Azir: "mid", Bard: "support", Belveth: "jungle", Blitzcrank: "support",
  Brand: "support mid jungle", Braum: "support", Briar: "jungle", Caitlyn: "bot", Camille: "top", Cassiopeia: "mid top",
  Chogath: "top mid", Corki: "mid", Darius: "top", Diana: "jungle mid", DrMundo: "top jungle", Draven: "bot",
  Ekko: "jungle mid", Elise: "jungle", Evelynn: "jungle", Ezreal: "bot", Fiddlesticks: "jungle", Fiora: "top",
  Fizz: "mid", Galio: "mid support", Gangplank: "top", Garen: "top", Gnar: "top", Gragas: "jungle top",
  Graves: "jungle", Gwen: "top jungle", Hecarim: "jungle", Heimerdinger: "mid top support", Hwei: "mid support",
  Illaoi: "top", Irelia: "top mid", Ivern: "jungle", Janna: "support", JarvanIV: "jungle", Jax: "top jungle",
  Jayce: "top mid", Jhin: "bot", Jinx: "bot", KSante: "top", Kaisa: "bot", Kalista: "bot", Karma: "support mid",
  Karthus: "jungle mid", Kassadin: "mid", Katarina: "mid", Kayle: "top mid", Kayn: "jungle", Kennen: "top mid",
  Khazix: "jungle", Kindred: "jungle", Kled: "top", KogMaw: "bot", Leblanc: "mid", LeeSin: "jungle",
  Leona: "support", Lillia: "jungle", Lissandra: "mid", Locke: "jungle mid", Lucian: "bot mid", Lulu: "support",
  Lux: "support mid", Malphite: "top support", Malzahar: "mid", Maokai: "support jungle top", MasterYi: "jungle",
  Mel: "mid support", Milio: "support", MissFortune: "bot", MonkeyKing: "jungle top", Mordekaiser: "top",
  Morgana: "support mid", Naafiri: "mid", Nami: "support", Nasus: "top", Nautilus: "support", Neeko: "mid support",
  Nidalee: "jungle", Nilah: "bot", Nocturne: "jungle", Nunu: "jungle", Olaf: "top jungle", Orianna: "mid",
  Ornn: "top", Pantheon: "support top mid", Poppy: "top jungle support", Pyke: "support", Qiyana: "mid",
  Quinn: "top", Rakan: "support", Rammus: "jungle", RekSai: "jungle", Rell: "support", Renata: "support",
  Renekton: "top", Rengar: "jungle top", Riven: "top", Rumble: "top mid", Ryze: "mid top", Samira: "bot",
  Sejuani: "jungle", Senna: "support bot", Seraphine: "support mid bot", Sett: "top support", Shaco: "jungle",
  Shen: "top support", Shyvana: "jungle", Singed: "top", Sion: "top", Sivir: "bot", Skarner: "jungle top",
  Smolder: "bot mid", Sona: "support", Soraka: "support", Swain: "support mid bot", Sylas: "mid jungle",
  Syndra: "mid", TahmKench: "top support", Taliyah: "jungle mid", Talon: "mid jungle", Taric: "support",
  Teemo: "top", Thresh: "support", Tristana: "bot mid", Trundle: "jungle top", Tryndamere: "top",
  TwistedFate: "mid", Twitch: "bot", Udyr: "jungle top", Urgot: "top", Varus: "bot mid", Vayne: "bot top",
  Veigar: "mid support", Velkoz: "support mid", Vex: "mid", Vi: "jungle", Viego: "jungle", Viktor: "mid",
  Vladimir: "mid top", Volibear: "top jungle", Warwick: "jungle top", Xayah: "bot", Xerath: "support mid",
  XinZhao: "jungle", Yasuo: "mid top", Yone: "mid top", Yorick: "top", Yunara: "bot", Yuumi: "support",
  Zaahen: "top", Zac: "jungle", Zed: "mid", Zeri: "bot", Ziggs: "mid bot", Zilean: "support mid", Zoe: "mid",
  Zyra: "support",
};

/** Positions of a champion, main one first. Falls back to a guess from class tags for new champions. */
export function championRoles(id: string, tags: string[] = []): Role[] {
  const row = TABLE[id];
  if (row) return row.split(" ") as Role[];
  const main = tags[0];
  if (main === "Marksman") return ["bot"];
  if (main === "Support") return ["support"];
  if (main === "Mage") return ["mid"];
  if (main === "Assassin") return ["mid", "jungle"];
  if (main === "Tank") return ["top", "support"];
  return ["top"];
}

/**
 * Fills unknown roles of one team: each champion gets its first usual role that nobody in the team has yet.
 * `known[i]` is the role reported by the game (or null); champions without data keep null.
 */
export function fillRoles(champs: ({ id: string; tags: string[] } | null)[], known: (Role | null)[]): (Role | null)[] {
  const roles = [...known];
  const taken = new Set(roles.filter(Boolean));
  champs.forEach((c, i) => {
    if (roles[i] || !c) return;
    const r = championRoles(c.id, c.tags).find((x) => !taken.has(x));
    if (r) {
      roles[i] = r;
      taken.add(r);
    }
  });
  return roles;
}
