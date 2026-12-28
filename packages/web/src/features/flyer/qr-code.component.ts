import type { Html } from "effect/ui/html";
import { correction, generate } from "lean-qr";
import { toSvgPath } from "lean-qr/extras/svg";

type QrCodeOptions = {
  readonly url: string;
  readonly label: string;
};

/** A link as a black QR code. Leave white space four of its squares wide on every side. */
export const QrCode = <M>(h: Html.H<M>, { url, label }: QrCodeOptions) => {
  // Q still scans with an eighth of the code stained. H survives more, but its squares are smaller.
  const code = generate(url, { minCorrectionLevel: correction.Q, maxCorrectionLevel: correction.Q });

  return h.svg
    .class("qr-code")
    .attrs({
      viewBox: `0 0 ${String(code.size)} ${String(code.size)}`,
      role: "img",
      "aria-label": label,
      "shape-rendering": "crispEdges",
    })
    // One outline around the dark squares. Drawn separately, they print with hairlines between them.
    .children(h.path.attrs({ d: toSvgPath(code), fill: "#000" }));
};
