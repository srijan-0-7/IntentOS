import type { HandedFile } from "../../../shared/tailor";

/** A file the person handed over. It stays on this device until they download the ZIP. */
export interface OwnFile extends HandedFile { file: File }

export const MAX_FILES = 40;
export const MAX_TOTAL_MB = 80;
export const ACCEPT = "image/*,video/*,.glb,.gltf,.obj,.fbx,.usdz,.stl,.blend,.bin,.mtl,.woff2,.woff,.ttf,.otf,.pdf,.txt,.md,.csv,.xlsx,.docx";

const KINDS: [RegExp, string][] = [
  [/\.(?:glb|gltf|obj|fbx|usdz|stl|blend)$/i, "3D model"],
  [/\.(?:mp4|mov|webm|m4v)$/i, "video"],
  [/\.(?:woff2?|ttf|otf)$/i, "font"],
  [/\.(?:pdf|txt|md|csv|xlsx|docx)$/i, "document"],
  [/\.(?:png|jpe?g|webp|avif|gif|svg|heic|tiff?)$/i, "picture"],
];

/** Takes what it can, and says in words what it left out. */
export function addFiles(have: OwnFile[], incoming: Iterable<File>): { files: OwnFile[]; note: string | null } {
  const files = [...have];
  const refused: string[] = [];
  let bytes = have.reduce((n, f) => n + f.file.size, 0);
  for (const file of incoming) {
    let kind = KINDS.find(([re]) => re.test(file.name))?.[1];
    if (kind === "picture" && /logo|mark|icon|brand/i.test(file.name)) kind = "logo";
    if (!kind) { refused.push(`${file.name} is a type the builder cannot use`); continue; }
    if (files.length >= MAX_FILES) { refused.push(`${file.name} is over the limit of ${MAX_FILES} files`); continue; }
    if (bytes + file.size > MAX_TOTAL_MB * 1024 * 1024) { refused.push(`${file.name} would take it over ${MAX_TOTAL_MB} MB`); continue; }
    const dot = file.name.lastIndexOf(".");
    const base = file.name.slice(0, dot).normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50) || kind.toLowerCase().replace(/\W+/g, "-");
    // Documents such as a price list are for the builder to read. Anything in public/ would be on the web.
    const dir = kind === "document" ? "from-you" : "public/from-you";
    const ext = file.name.slice(dot).toLowerCase();
    let path = `${dir}/${base}${ext}`;
    for (let n = 2; files.some((f) => f.path === path); n++) path = `${dir}/${base}-${n}${ext}`;
    files.push({ path, kind, file });
    bytes += file.size;
  }
  return { files, note: refused.length ? `Left out: ${refused.join("; ")}.` : null };
}
