import type { Html } from "effect/ui/html";
import { correction, generate } from "lean-qr";
import { toSvgPath } from "lean-qr/extras/svg";

type QrCodeOptions = {
  readonly url: string;
  readonly label: string;
};

/** Draws a link as a QR code. Scanners need a white margin around it, four of its squares wide. */
export const QrCode = <M>(h: Html.H<M>, { url, label }: QrCodeOptions) => {
  // H survives more damage than Q, but its squares print smaller.
  const code = generate(url, { minCorrectionLevel: correction.Q, maxCorrectionLevel: correction.Q });

  return h.svg
    .class("qr-code")
    .attrs({
      viewBox: `0 0 ${String(code.size)} ${String(code.size)}`,
      role: "img",
      "aria-label": label,
      "shape-rendering": "crispEdges",
    })
    .children(h.path.attrs({ d: toSvgPath(code), fill: "#000" }));
};
