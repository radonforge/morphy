import { useEffect, useMemo } from "react";
import * as THREE from "three";

const FONT = '500 64px system-ui, -apple-system, "Segoe UI", sans-serif';
const FONT_PX = 64;
const LINE_PX = FONT_PX * 1.4;
const OUTLINE_PX = 6;
const COLOR = "#eef4ff";
const OUTLINE_COLOR = "#11161f";
const ANISOTROPY = 4;

/** `text` outlined on a transparent canvas just large enough for it. */
function drawLabel(text: string): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) return canvas;
  context.font = FONT;
  canvas.width = Math.ceil(context.measureText(text).width + 2 * OUTLINE_PX);
  canvas.height = Math.ceil(LINE_PX + 2 * OUTLINE_PX);
  context.font = FONT;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.lineJoin = "round";
  context.lineWidth = 2 * OUTLINE_PX;
  context.strokeStyle = OUTLINE_COLOR;
  context.fillStyle = COLOR;
  context.strokeText(text, canvas.width / 2, canvas.height / 2);
  context.fillText(text, canvas.width / 2, canvas.height / 2);
  return canvas;
}

/**
 * A name floating in the scene, always facing the camera, `size` world units to the em. Drawn by
 * the browser in the system's own font, so any script or emoji a player types shows, and no font
 * is downloaded: drei's `Text` fetches one from a public CDN for every page that shows a name.
 */
export function Nameplate({
  text,
  size,
  position,
}: {
  text: string;
  size: number;
  position: [number, number, number];
}) {
  const label = useMemo(() => {
    const canvas = drawLabel(text);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = ANISOTROPY;
    return { texture, width: canvas.width / FONT_PX, height: canvas.height / FONT_PX };
  }, [text]);

  useEffect(() => () => label.texture.dispose(), [label]);

  return (
    <sprite position={position} scale={[label.width * size, label.height * size, 1]}>
      <spriteMaterial map={label.texture} depthWrite={false} />
    </sprite>
  );
}
