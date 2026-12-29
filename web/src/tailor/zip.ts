import { strToU8, zipSync, type Zippable } from "fflate";
import type { Direction, KitFile } from "../../../shared/contract";
import { starterFiles, type Piece, type SkillSet } from "../../../shared/tailor";

// The scene files the showroom runs are the ones that go in the ZIP, read as text at build time.
const RAW = import.meta.glob(["../scenes/*.tsx", "../scenes/*.ts", "../scenes/*.css", "../scenes/*.d.ts"], { query: "?raw", import: "default" }) as Record<string, () => Promise<string>>;

export async function buildZip(input: { direction: Direction; pieces: Piece[]; prompt: string; kit: KitFile[]; files: { path: string; kind: string; file: File }[] }): Promise<{ blob: Blob; files: number }> {
  const [skills, ...scenes] = await Promise.all([
    fetch("/skills.json").then((r) => { if (!r.ok) throw new Error("The skill files did not load. Try again."); return r.json() as Promise<{ sets: SkillSet[] }>; }),
    ...Object.entries(RAW).map(async ([path, read]) => [path.split("/").pop()!, await read()] as const),
  ]);
  const own = await Promise.all(input.files.map(async (f) => [f.path, [new Uint8Array(await f.file.arrayBuffer()), { level: 0 }]] as const));
  const files = starterFiles({ ...input, files: input.files.map(({ path, kind }) => ({ path, kind })), scenes: Object.fromEntries(scenes), skills: skills.sets });
  const bytes = zipSync({ ...Object.fromEntries(files.map((f) => [f.path, strToU8(f.content)])), ...Object.fromEntries(own) } as Zippable, { level: 6 });
  return { blob: new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "application/zip" }), files: files.length + own.length };
}

export function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
