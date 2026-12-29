// Tools the build plan can ask the user's coding agent to install.
// Install commands were read from each project's README on 2026-12-20. Update this file, not the plan builder, when they change.
// The components users audition are in library.ts.

export type SourceId = "gsap" | "lenis" | "three" | "rive" | "playwright" | "emil" | "taste" | "impeccable" | "reactbits" | "vanta" | "figma";

export interface Source {
  id: SourceId;
  name: string;
  repo: string;
  /** What the agent uses it for, one line. */
  role: string;
  /** Shell commands to install, in order. */
  install: string[];
  /** One-time setup that is not a shell command. */
  setup?: string;
}

export const SOURCES: Record<SourceId, Source> = {
  gsap: {
    id: "gsap",
    name: "GSAP and its skills",
    repo: "https://github.com/greensock/gsap-skills",
    role: "Timelines, ScrollTrigger scrubbing, SplitText, Flip, Draggable. It moves the material; it is not the idea.",
    install: ["npx skills add https://github.com/greensock/gsap-skills", "npm i gsap"],
  },
  lenis: {
    id: "lenis",
    name: "Lenis",
    repo: "https://github.com/darkroomengineering/lenis",
    role: "Smooth scroll on the same clock as ScrollTrigger. Honours reduced motion.",
    install: ["npm i lenis"],
  },
  three: {
    id: "three",
    name: "Three.js",
    repo: "https://github.com/mrdoob/three.js",
    role: "Real-time 3D and shaders for the signature moment, with Draco or Meshopt compressed GLB files.",
    install: ["npm i three"],
  },
  rive: {
    id: "rive",
    name: "Rive",
    repo: "https://github.com/rive-app/rive-wasm",
    role: "Drawn, state-driven animation such as signatures, marks and icons.",
    install: ["npm i @rive-app/canvas"],
    setup: "The .riv file is drawn in the Rive editor. If nobody can make one, draw the same thing as SVG paths and animate them with GSAP.",
  },
  playwright: {
    id: "playwright",
    name: "Playwright",
    repo: "https://github.com/microsoft/playwright-mcp",
    role: "Runs study.mjs on the reference and on the build, and lets the agent click through the site.",
    install: ["npm i -D playwright", "npx playwright install chromium", "claude mcp add playwright -- npx @playwright/mcp@latest --headless --isolated"],
  },
  emil: {
    id: "emil",
    name: "Emil Kowalski skills",
    repo: "https://github.com/emilkowalski/skills",
    role: "Easing, duration and choreography rules for the small interactions.",
    install: ["npx skills@latest add emilkowalski/skills"],
  },
  taste: {
    id: "taste",
    name: "Taste",
    repo: "https://github.com/leonxlnx/taste-skill",
    role: "Layout, type, copy and spacing judgement, with a browser checker. Where it argues against a scene the user kept, the user wins.",
    install: ["npx skills add https://github.com/Leonxlnx/taste-skill --skill design-taste-frontend"],
  },
  reactbits: {
    id: "reactbits",
    name: "React Bits",
    repo: "https://github.com/DavidHDev/react-bits",
    role: "Source for the shader, type and pointer components the user kept. Installed from its own registry as editable source. MIT + Commons Clause: use it in the site, do not resell the components.",
    install: [],
    setup: 'components.json needs "registries": {"@react-bits": "https://reactbits.dev/r/{name}.json"}, then npx shadcn@latest add @react-bits/<Name>-TS-CSS',
  },
  vanta: {
    id: "vanta",
    name: "Vanta.js",
    repo: "https://github.com/tengbao/vanta",
    role: "3D scenes that follow the pointer. Needs its own older Three.js, installed beside the current one.",
    install: ["npm i vanta three-r134@npm:three@0.134.0"],
  },
  impeccable: {
    id: "impeccable",
    name: "Impeccable",
    repo: "https://github.com/pbakaus/impeccable",
    role: "Accessibility, performance and responsive audit at the end. It does not choose the design.",
    install: ["npx impeccable install"],
    setup: "Reload the agent after installing so the /impeccable commands load.",
  },
  figma: {
    id: "figma",
    name: "Figma MCP (remote)",
    repo: "https://developers.figma.com/docs/figma-mcp-server/",
    role: "Reads real frames, variables and screenshots from the user's Figma file.",
    install: ["claude mcp add --transport http figma https://mcp.figma.com/mcp"],
    setup: "In Claude Code: /mcp > figma > Authenticate; a browser tab opens and the account owner clicks Allow access.",
  },
};
