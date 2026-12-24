/**
 * Objects on pedestals. Each one stands for a part of the work and opens a panel to turn it around and see related projects.
 *
 * ADD AN OBJECT: put an optimized GLB in public/models/mansion/ and credit it in CREDITS.md there, describe it here,
 * then place it in a room of mansion-rooms.ts: `pedestals: [{ object: "laptop", at: [dx, dz] }]` (metres from the room centre).
 */
export type MuseumObject = {
  /** File in public/models/mansion/. */
  file: string;
  /** Longest side on the pedestal, in metres. Small things are shown larger than life. */
  size: number;
  /** Lean back in degrees, for flat things that would otherwise lie on the pedestal unseen. */
  tilt?: number;
  title: string; theme: string; story: string;
  /** Index in profile.skillGroups. */
  skill?: number;
  /** Lists the career steps from profile.journey. */
  journey?: boolean;
  /** Slugs from content/projects. */
  projects?: string[]; experiments?: string[];
  credit: { name: string; author: string; source: string };
};
const from = (id: string, name: string, author: string) => ({ name, author, source: `https://polyhaven.com/a/${id}` });

export const OBJECTS = {
  laptop: {
    file: "classic_laptop-v1", size: .78, title: "The laptop", theme: "Frontend", skill: 0,
    story: "Admin panels, a design system, product sites and this island: the parts of software people see and touch.",
    projects: ["apex-admin-panels", "apex-design-system", "mivi-official-website"],
    credit: from("classic_laptop", "Classic Laptop", "Arrangemonk"),
  },
  board: {
    file: "circuit_board-v1", size: .8, tilt: 50, title: "The circuit board", theme: "Backend", skill: 1,
    story: "The part nobody sees: APIs, data and access rules behind the screen.",
    projects: ["staffly"], experiments: ["titan-temp-mail"],
    credit: from("circuit_board", "Circuit Board", "Benny Weimer"),
  },
  radio: {
    file: "vintage_radio_transceiver-v1", size: .85, title: "The radio", theme: "AI tools", skill: 2,
    story: "Talking to a machine once took a handset. Now it takes a good prompt and a well-planned agent.",
    experiments: ["iopaint-bulk", "auto-job-search-apply", "fit-ai-pro"],
    credit: from("vintage_radio_transceiver", "Vintage Radio Transceiver", "Mateusz Sadek"),
  },
  toolbox: {
    file: "metal_toolbox-v1", size: .8, title: "The toolbox", theme: "Automation", skill: 3,
    story: "Small tools that take over repeated work, from sorting files to handling job applications.",
    experiments: ["desktop-organizer", "auto-job-search-apply"],
    credit: from("metal_toolbox", "Metal Toolbox", "Mateusz Sadek"),
  },
  compass: {
    file: "seadogs_compass-v1", size: .62, title: "The compass", theme: "Career path", journey: true,
    story: "From mechanical engineering to business operations, then on to frontend development and AI automation.",
    credit: from("seadogs_compass", "Seadogs Compass", "Benny Weimer"),
  },
  gamepad: {
    file: "gamepad-v1", size: .7, tilt: 62, title: "The gamepad", theme: "Interactive 3D",
    story: "Websites you can walk through and play with. This mansion is one of them.",
    projects: ["sculpt-verse"], experiments: ["3d-animal-world", "forest-life"],
    credit: from("gamepad", "Gamepad", "Josh Dean"),
  },
  camera: {
    file: "vintage_video_camera-v1", size: .72, title: "The film camera", theme: "Creative work",
    story: "Showcases for creative businesses, and the tools that keep their images in order.",
    projects: ["pro-shoot", "sculpt-verse"], experiments: ["shoot-asset"],
    credit: from("vintage_video_camera", "Vintage Video Camera", "James Ray Cock, Jenelle van Heerden"),
  },
} as const satisfies Record<string, MuseumObject>;
export type ObjectKey = keyof typeof OBJECTS;
export const museumObject = (key: ObjectKey): MuseumObject => OBJECTS[key];
export const objectUrl = (key: ObjectKey) => `/models/mansion/${OBJECTS[key].file}.glb`;
/** Height of a pedestal's top above the floor. */
export const PEDESTAL_TOP = 1.06;
