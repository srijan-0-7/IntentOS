import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import type { Direction } from "../../../shared/contract";
import type { ProductProps } from "../scenes/stage";
import type { OwnFile } from "./ownFiles";
import type { ModelReport, Turn } from "./importModel";

const Look = lazy(async () => ({ default: (await import("../scenes/ExplodedObject")).ExplodedObject as (p: ProductProps) => React.JSX.Element }));

/** The model the page is built around: the files it came from, how it was turned, and the clean GLB made of them. */
export interface LeadModel { source: File; beside: File[]; turn: Turn; own: OwnFile; report: ModelReport }

export async function readModel(source: File, beside: File[], turn: Turn = { spin: 0, tip: 0 }, note?: string): Promise<LeadModel> {
  const { importModel, asOwnFile } = await import("./importModel");
  const made = await importModel(source, beside, turn);
  return { source, beside, turn, own: asOwnFile(made, source, note), report: made.report };
}

/** An address for the file that the scenes can load, given back when the file changes. */
export function useModelUrl(lead: LeadModel | null): string | undefined {
  const file = lead?.own.file;
  const url = useMemo(() => (file ? URL.createObjectURL(file) : undefined), [file]);
  // Scenes may still be reading it when it changes.
  useEffect(() => () => { if (url) setTimeout(() => URL.revokeObjectURL(url), 10_000); }, [url]);
  return url;
}

const size = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

interface Props { lead: LeadModel | null; url?: string; direction: Direction; busy: boolean; error: string | null; live: boolean; onPick: (files: File[]) => void; onTurn: (t: Turn) => void; onRemove: () => void }

export function ModelCard({ lead, url, direction, busy, error, live, onPick, onTurn, onRemove }: Props) {
  const rest = useRef(0), [over, setOver] = useState(false);
  const input = <input type="file" multiple accept=".glb,.gltf,.obj,.fbx,.usdz,.stl,.blend,.bin,.mtl,.png,.jpg,.jpeg,.webp" className="tl-sr" id="own-model" disabled={busy} onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ""; if (f.length) onPick(f); }} />;
  return (
    <section className="tl-model" aria-label="Your 3D model" aria-busy={busy} data-over={over || undefined}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); e.stopPropagation(); setOver(false); const f = [...e.dataTransfer.files]; if (f.length && !busy) onPick(f); }}>
      {input}
      {lead ? (
        <>
          <div className="tl-model-look">
            {live && url && <Suspense fallback={null}><Look key={url} form={direction.form} model={url} word={direction.word} colours={direction.colours} progress={rest} /></Suspense>}
          </div>
          <div className="tl-model-text">
            <p><strong>{lead.source.name}</strong></p>
            <p className="tl-dim">{lead.report.parts === 1 ? "One solid piece" : `${lead.report.parts} pieces that can move`}, {Math.round(lead.report.triangles).toLocaleString("en")} triangles, {size(lead.report.bytes)}</p>
            {lead.report.notes.map((n) => <p key={n} className="tl-note">{n}</p>)}
            <div className="tl-actions">
              <button type="button" className="tl-btn" disabled={busy} onClick={() => onTurn({ ...lead.turn, spin: (lead.turn.spin + 1) % 4 })}>Turn it</button>
              <button type="button" className="tl-btn" disabled={busy} onClick={() => onTurn({ ...lead.turn, tip: (lead.turn.tip + 1) % 4 })}>Tip it over</button>
              <label htmlFor="own-model" className="tl-btn ghost">Use another</label>
              <button type="button" className="tl-btn ghost" disabled={busy} onClick={onRemove}>Remove</button>
            </div>
          </div>
        </>
      ) : (
        <div className="tl-model-text">
          <p><strong>Have a 3D model of it?</strong></p>
          <p className="tl-dim">Add it and it plays in the scenes, lit like a studio photo. GLB, glTF, OBJ, FBX, USDZ or STL. It stays on this device.</p>
          <div className="tl-actions"><label htmlFor="own-model" className="tl-btn">Add a 3D model</label></div>
        </div>
      )}
      <p className="tl-note" role="status">{busy ? "Reading the model. A big one takes a few seconds." : ""}</p>
      {error && <p className="tl-error" role="alert">{error}</p>}
    </section>
  );
}
