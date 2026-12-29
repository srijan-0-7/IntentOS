import { Component, Suspense, lazy, type ComponentType, type ReactNode } from "react";
import type { Direction } from "../../../shared/contract";
import { pieceContext, type Piece } from "../../../shared/tailor";
import type { Progress } from "../scenes/Scene";

// Each component is its own chunk, so nothing here costs anything until the showroom plays it.
type Any = ComponentType<Record<string, unknown>>;
const load = (f: () => Promise<unknown>, name = "default") => lazy(async () => ({ default: ((await f()) as Record<string, Any>)[name]! }));

const COMPONENTS: Record<string, Any> = {
  ExplodedObject: load(() => import("../scenes/ExplodedObject"), "ExplodedObject"),
  Cutaway: load(() => import("../scenes/Cutaway"), "Cutaway"),
  CloseUp: load(() => import("../scenes/CloseUp"), "CloseUp"),
  Assemble: load(() => import("../scenes/Assemble"), "Assemble"),
  XRay: load(() => import("../scenes/XRay"), "XRay"),
  FlyThrough: load(() => import("../scenes/FlyThrough"), "FlyThrough"),
  ShatterReveal: load(() => import("../scenes/ShatterReveal"), "ShatterReveal"),
  DoubleTake: load(() => import("../scenes/DoubleTake"), "DoubleTake"),
  CylinderType: load(() => import("../scenes/CylinderType"), "CylinderType"),
  LiquidLens: load(() => import("../scenes/LiquidLens"), "LiquidLens"),
  DrawnJourney: load(() => import("../scenes/DrawnJourney"), "DrawnJourney"),
  VantaScene: load(() => import("../scenes/VantaScene"), "VantaScene"),
  Ferrofluid: load(() => import("../vendor/reactbits/Ferrofluid")),
  LightTunnel: load(() => import("../vendor/reactbits/LightTunnel")),
  LaserFlow: load(() => import("../vendor/reactbits/LaserFlow")),
  Topography: load(() => import("../vendor/reactbits/Topography")),
  LiquidChrome: load(() => import("../vendor/reactbits/LiquidChrome")),
  Hyperspeed: load(() => import("../vendor/reactbits/Hyperspeed")),
  MetallicPaint: load(() => import("../vendor/reactbits/MetallicPaint")),
  ElasticMesh: load(() => import("../vendor/reactbits/ElasticMesh")),
  WarpText: load(() => import("../vendor/reactbits/WarpText")),
  TextPressure: load(async () => { await import("@fontsource-variable/roboto-flex/full.css"); return import("../vendor/reactbits/TextPressure"); }),
  SplitFlapText: load(() => import("../vendor/reactbits/SplitFlapText")),
  AcidSquares: load(() => import("../vendor/reactbits/AcidSquares")),
  Ballpit: load(() => import("../vendor/reactbits/Ballpit")),
  EvilEye: load(() => import("../vendor/reactbits/EvilEye")),
  Balatro: load(() => import("../vendor/reactbits/Balatro")),
  Heatwave: load(() => import("../vendor/reactbits/Heatwave")),
  HoloMosaic: load(() => import("../vendor/reactbits/HoloMosaic")),
  CRTWarp: load(() => import("../vendor/reactbits/CRTWarp")),
  NeonLogo: load(() => import("../vendor/reactbits/NeonLogo")),
  Magnet: load(() => import("../vendor/reactbits/Magnet")),
};

/** One component failing (no WebGL, say) must not take the page down. */
class Guard extends Component<{ children: ReactNode; onFail?: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onFail?.(); }
  render() { return this.state.failed ? <div className="sr-fail">This one could not run on your device.</div> : this.props.children; }
}

/** Draws a piece exactly as the generated project does: same props, same wrapper. */
export function PlayPiece({ piece, direction, progress, order, modelUrl }: { piece: Piece; direction: Direction; progress: Progress; order?: string[]; /** The user's model, before it has a place on a server. */ modelUrl?: string }) {
  const c = pieceContext(direction, piece.id, order);
  const C = COMPONENTS[piece.name]!;
  const props = { ...piece.props(c), ...(piece.role === "scroll" ? { progress } : {}), ...(c.model ? { model: modelUrl } : {}) };
  return (
    <div className={piece.box ?? "sc-fill"}>
      <Guard>
        <Suspense fallback={null}>
          {piece.id === "magnet"
            ? <C {...props}><button type="button" className="sc-button" style={{ color: c.colours.bg }}>{c.action}</button></C>
            : <C {...props} />}
        </Suspense>
      </Guard>
    </div>
  );
}
