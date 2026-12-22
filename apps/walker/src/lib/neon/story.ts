// The whole adventure as data. No imports, so it can be tested in plain Node.

export type SceneId = "bay" | "wynwood" | "ocho" | "circle" | "mangrove" | "tower" | "dawn";
export type Trait = "color" | "memory" | "tide";

export interface Choice {
  label: string;
  to: string;
  gain?: Trait;
}
export interface Stop {
  name: string;
  why: string;
  /** Search text for the map link */
  map: string;
}
export interface Node {
  scene: SceneId;
  place: string;
  text: string;
  choices: Choice[];
  ending?: { title: string; stops: Stop[] };
}
export interface Run {
  node: string;
  traits: Record<Trait, number>;
  visited: string[];
}

const STOPS = {
  walls: { name: "Wynwood Walls", why: "An outdoor street-art museum, open since 2009.", map: "Wynwood Walls Miami" },
  streets: { name: "Wynwood side streets", why: "Walk a block off the main drag. The murals change constantly.", map: "Wynwood Art District Miami" },
  pamm: { name: "Pérez Art Museum Miami", why: "Hanging gardens over the bay. Stay for the light at dusk.", map: "Perez Art Museum Miami" },
  domino: { name: "Domino Park", why: "Máximo Gómez Park on Calle Ocho, where the regulars play for keeps.", map: "Maximo Gomez Park Domino Miami" },
  ocho: { name: "Calle Ocho", why: "Coffee at a ventanita, music through open doors.", map: "Calle Ocho Little Havana Miami" },
  freedom: { name: "Freedom Tower", why: "Built in 1925. Cuban refugees were received here in the 1960s and 70s.", map: "Freedom Tower Miami" },
  circle: { name: "Miami Circle", why: "A Tequesta site about 2,000 years old, at the mouth of the river.", map: "Miami Circle National Historic Landmark" },
  oleta: { name: "Oleta River State Park", why: "Paddle through real mangrove tunnels.", map: "Oleta River State Park" },
  mover: { name: "Metromover", why: "A free elevated ride between the downtown towers.", map: "Metromover Bayfront Park Station Miami" },
  ocean: { name: "Ocean Drive", why: "Deco facades and actual neon. Go after dark.", map: "Ocean Drive Art Deco Historic District Miami Beach" },
} satisfies Record<string, Stop>;

export const NODES: Record<string, Node> = {
  start: {
    scene: "bay",
    place: "Biscayne Bay, 2084",
    text: "The bay took the ground floors. Miami moved up one and kept dancing. Tonight the Signal, the city's whole memory, goes silent at sunrise. Three keepers each hold a piece. You have a fast boat and until dawn.",
    choices: [
      { label: "Follow the color to Wynwood", to: "wynwood" },
      { label: "Follow the drums to Calle Ocho", to: "ocho" },
      { label: "Follow the current to the Circle", to: "circle" },
    ],
  },
  wynwood: {
    scene: "wynwood",
    place: "Wynwood Canal",
    text: "The walls here paint themselves, listening to whoever drifts by. A woman in a chrome respirator holds out a spray can that hums. “It only works,” says Pigment, “if you give it something true.”",
    choices: [
      { label: "Paint someone you miss", to: "wynwood_true", gain: "memory" },
      { label: "Paint the city you want", to: "wynwood_bold", gain: "color" },
    ],
  },
  wynwood_true: {
    scene: "wynwood",
    place: "Wynwood Canal",
    text: "The face rises forty feet tall and blinks. Every boat on the canal cuts its engine. Pigment lifts her mask, just for a second, and drops the first piece of the Signal in your palm. It is warm.",
    choices: [],
  },
  wynwood_bold: {
    scene: "wynwood",
    place: "Wynwood Canal",
    text: "Your line leaps from wall to wall: towers with gardens, trains over water, a beach on every roof. The whole canal starts copying you. “Show-off,” says Pigment, delighted, and hands you her piece of the Signal.",
    choices: [],
  },
  ocho: {
    scene: "ocho",
    place: "Calle Ocho, second floor",
    text: "The park floats now, and so do the dominoes. Don Tino has not lost since 2061. He slides a tile across the air. “Win and take my piece,” he says. “Or sit, and I will tell you what it cost.”",
    choices: [
      { label: "Play to win", to: "ocho_win", gain: "color" },
      { label: "Sit and listen", to: "ocho_listen", gain: "memory" },
    ],
  },
  ocho_win: {
    scene: "ocho",
    place: "Calle Ocho, second floor",
    text: "You slam the double nine so hard the streetlights flicker. Silence. Then the whole block roars, somebody finds a trumpet, and Don Tino bows like a man who has waited years to be beaten. The piece is yours.",
    choices: [],
  },
  ocho_listen: {
    scene: "ocho",
    place: "Calle Ocho, second floor",
    text: "He names every person who crossed water to get here: his grandmother, a drummer from Jacmel, a nurse from Managua. It takes an hour. You remember all of them. He folds the piece into your hand and closes your fingers.",
    choices: [],
  },
  circle: {
    scene: "circle",
    place: "The Miami Circle",
    text: "Twenty-four pillars of light stand where the river meets the bay, on ground older than every tower around it. Something is breathing beneath the stone. It wants to know why you came.",
    choices: [
      { label: "“To ask permission”", to: "circle_ask", gain: "memory" },
      { label: "“To learn how you survived”", to: "circle_dive", gain: "tide" },
    ],
  },
  circle_ask: {
    scene: "circle",
    place: "The Miami Circle",
    text: "Nobody has asked in a very long time. The light bends down to your height. You hear a word you do not know and somehow understand: guest. A piece of the Signal settles on the water beside you.",
    choices: [],
  },
  circle_dive: {
    scene: "mangrove",
    place: "The Root Roads",
    text: "The water opens. You glide under miles of mangrove, each root holding back a little of the sea. This is what saved the city: not walls, but ten thousand small hands. One lets go of its piece of the Signal.",
    choices: [],
  },
  tower: {
    scene: "tower",
    place: "The Freedom Tower",
    text: "The Signal burns at the top of the old tower, the one that has always welcomed people off the water. The sky is going pink. You can send one message before sunrise, and Miami will become it.",
    choices: [
      { label: "Send the color", to: "end_color" },
      { label: "Send the names", to: "end_memory" },
      { label: "Send the tide", to: "end_tide" },
      { label: "Send nothing. Keep it.", to: "end_vice" },
    ],
  },
  end_color: {
    scene: "dawn",
    place: "Sunrise",
    text: "Every blank wall from Homestead to Aventura wakes up in color. By noon there are no strangers, only collaborators. Somewhere a forty-foot version of you winks.",
    choices: [],
    ending: { title: "The Painted City", stops: [STOPS.walls, STOPS.streets, STOPS.pamm] },
  },
  end_memory: {
    scene: "dawn",
    place: "Sunrise",
    text: "The names go out over every speaker, balcony and boat radio. People stop and say them back. The city remembers who built it, and it never goes silent again.",
    choices: [],
    ending: { title: "The City That Remembers", stops: [STOPS.freedom, STOPS.domino, STOPS.ocho] },
  },
  end_tide: {
    scene: "dawn",
    place: "Sunrise",
    text: "The roots hear you first. By morning there is green between the towers and the water is moving like it has somewhere good to be. Miami stops fighting the sea and starts dancing with it.",
    choices: [],
    ending: { title: "High Tide, High Style", stops: [STOPS.circle, STOPS.oleta, STOPS.mover] },
  },
  end_vice: {
    scene: "dawn",
    place: "Sunrise",
    text: "You pocket the soul of the city, turn up the collar on your white jacket and open the throttle. It is wrong. It is also the best sunrise anyone has ever driven into.",
    choices: [],
    ending: { title: "One Last Getaway", stops: [STOPS.ocean, STOPS.mover, STOPS.ocho] },
  },
};

const PLACES = [
  { id: "wynwood", label: "Race to Wynwood" },
  { id: "ocho", label: "Cruise to Calle Ocho" },
  { id: "circle", label: "Drift to the Circle" },
] as const;

export function newRun(): Run {
  return { node: "start", traits: { color: 0, memory: 0, tide: 0 }, visited: [] };
}

/** Endings unlock by what you did; the getaway is always there. */
const NEEDS: Record<string, Trait> = { end_color: "color", end_memory: "memory", end_tide: "tide" };

export function choicesFor(run: Run): Choice[] {
  const node = NODES[run.node];
  if (!node || node.ending) return [];
  if (run.node === "tower") return node.choices.filter((c) => !NEEDS[c.to] || run.traits[NEEDS[c.to] as Trait] > 0);
  if (node.choices.length > 0) return node.choices;
  // Crossroads after each keeper: places you have not been, plus the tower once you hold two pieces.
  const next: Choice[] = PLACES.filter((p) => !run.visited.includes(p.id)).map((p) => ({ label: p.label, to: p.id }));
  if (run.visited.length >= 2) next.push({ label: "Run for the tower", to: "tower" });
  return next;
}

export function choose(run: Run, choice: Choice): Run {
  if (!NODES[choice.to]) throw new Error(`Unknown story node: ${choice.to}`);
  const visited = PLACES.some((p) => p.id === choice.to) ? [...run.visited, choice.to] : run.visited;
  const traits = choice.gain ? { ...run.traits, [choice.gain]: run.traits[choice.gain] + 1 } : run.traits;
  return { node: choice.to, traits, visited };
}

export function mapLink(stop: Stop): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(stop.map)}`;
}
