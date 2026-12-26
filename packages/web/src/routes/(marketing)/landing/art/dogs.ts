import { at, clamp, EMPTY, noise, type Shape } from "../../../../lib/art/dither.js";

/** Dog outlines, each 800 tall, adapted from PhyloPic (phylopic.org), all CC0 1.0. Terrier by David Orr
 * (legs and flank redrawn), doodle redrawn from an uncredited pup. `far` is the legs on the side facing away. */
const Outlines = {
  terrier: {
    width: 735,
    far: "M306 440L366 440C368 500 364 560 362 620C360 680 361 720 361 750C361 775 357 784 341 784L290 784C268 784 264 772 270 760C280 746 298 742 302 722C308 690 305 640 305 590C304 540 303 490 306 440ZM496 420C494 470 504 515 530 550C556 582 562 620 562 665C562 700 560 722 552 736C540 748 518 752 516 768C515 780 526 784 546 784L590 784C606 784 610 776 608 758C605 720 612 675 622 635C632 605 632 585 624 562L640 420Z",
    body: "M227 2Q222 2 215 5Q207 9 198 16Q189 23 186 25Q183 26 166 26Q150 26 142 23Q135 20 130 22Q126 24 124 29Q122 34 119 38Q116 41 106 48Q96 54 88 57Q80 59 68 61Q56 63 34 64Q11 65 8 67Q4 69 2 74Q1 78 2 93Q3 109 5 118Q8 127 12 133Q16 139 32 156Q49 174 53 176Q57 179 63 180Q68 181 86 180Q104 179 114 179Q123 179 128 181Q132 182 135 186Q139 189 147 201Q154 213 161 227Q168 241 174 269Q180 297 180 302C181 322 165 340 165 372C165 405 178 434 194 462C204 500 208 560 206 620C205 670 206 705 199 733C190 750 162 756 157 776C154 792 168 800 190 800L246 800C262 800 267 790 266 772C264 740 267 700 269 650C271 590 276 540 298 508C312 492 332 488 352 480C400 462 440 440 480 428C505 422 520 440 533 470C546 502 564 532 592 562C626 596 648 622 652 660C656 700 656 724 647 742C637 756 612 760 608 778C606 794 620 800 642 800L694 800C710 800 712 788 710 768C706 730 712 680 722 640C732 612 732 590 722 565C706 520 691 450 691 385C691 339 690 330 679 287C666 236 669 204 652 170C642 150 636 142 636 121Q636 109 640 78Q644 47 644 39Q644 30 643 25Q642 19 639 16Q636 12 632 12Q628 13 614 21Q599 29 595 33Q591 38 586 49Q582 59 580 83Q577 107 576 110Q575 113 573 115Q572 116 538 124Q505 131 476 146Q447 160 438 163Q429 167 420 168Q412 169 384 168Q357 167 350 166Q343 165 340 162Q337 159 334 152Q331 146 327 131Q323 116 320 109Q317 103 309 92Q301 82 287 69Q272 57 266 39Q261 21 258 16Q256 12 253 10Q249 7 240 4Q232 2 227 2Z",
    collar: "M161 227Q257 207 327 131Q331 146 334 152Q265 226 167.75 244.5Q164.5 234 161 227Z",
  },
  doodle: {
    width: 667,
    far: "M520 400L586 400C590 450 606 520 610 580C613 640 612 690 613 712C616 730 625 738 637 742C657 746 667 756 666 770C665 780 655 784 635 784L590 784C577 784 572 778 572 764C572 700 575 640 572 590C568 545 556 520 520 500Z",
    body: "M452 0C500 -4 544 14 560 48C566 62 572 74 588 80C612 86 640 86 658 98C672 108 672 126 666 138C672 162 664 190 644 206C622 220 590 220 566 214C548 222 536 230 530 242C534 270 548 292 558 316C578 346 590 380 588 420C584 456 564 480 554 515C545 560 545 640 545 706C546 732 555 744 569 750C594 754 612 764 614 782C615 794 602 800 578 800L492 800C476 800 470 792 471 776C472 720 468 660 460 604C454 570 444 548 430 534C414 560 406 600 406 650C406 690 416 722 432 740C452 752 462 770 458 786C452 800 430 800 400 800L150 800C104 800 62 794 36 770C8 744 0 700 14 668C24 650 44 656 48 678C54 700 72 714 98 712C100 660 118 600 150 544C186 482 236 424 276 366C300 332 322 298 330 262L334 236C330 262 316 288 292 290C262 290 244 262 246 224C248 182 274 146 292 112C304 70 330 40 362 22C388 8 420 0 452 0Z",
    collar: "M334 226Q428 262 534 222Q529 232 530 242Q530 250 534 258Q428 298 326 262Q332 244 334 226Z",
  },
} as const;

const OUTLINE_HEIGHT = 800;
export type Breed = keyof typeof Outlines;

/** Blurs a mask into a rounded height map: three box blurs come close to a Gaussian. */
const inflate = (mask: Float32Array, width: number, height: number, radius: number) => {
  let from = mask;
  for (let pass = 0; pass < 6; pass++) {
    const to = new Float32Array(mask.length);
    const [stepX, stepY] = pass % 2 === 0 ? [1, 0] : [0, 1];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let sum = 0;
        for (let k = -radius; k <= radius; k++) {
          const sx = x + k * stepX;
          // Below the paws counts as more dog, so the light doesn't round off the feet.
          const sy = Math.min(height - 1, y + k * stepY);
          if (sx >= 0 && sx < width && sy >= 0) sum += at(from, sy * width + sx);
        }
        to[y * width + x] = sum / (2 * radius + 1);
      }
    }
    from = to;
  }
  return from;
};

export type DogShape = { readonly far: Shape; readonly body: Shape; readonly collar: Shape };

export type Rasterizer = (width: number, height: number) =>
  (path: string, scaleX: number, scaleY: number) => Uint8ClampedArray;

const browserRasterizer: Rasterizer = (width, height) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });

  return (path, scaleX, scaleY) => {
    if (context === null) return new Uint8ClampedArray(0);

    context.resetTransform();
    context.clearRect(0, 0, width, height);
    context.scale(scaleX, scaleY);
    context.fill(new Path2D(path));

    return context.getImageData(0, 0, width, height).data;
  };
};

/** Produces shaded masks for the dog’s far legs, body and collar at the requested pixel height. */
export const DogFigure = (breed: Breed, height: number, rasterize = browserRasterizer): DogShape => {
  const outline = Outlines[breed];
  const width = Math.max(1, Math.round((outline.width / OUTLINE_HEIGHT) * height));

  const draw = rasterize(width, height);
  const cover = (path: string) => {
    const data = draw(path, width / outline.width, height / OUTLINE_HEIGHT);

    return Float32Array.from({ length: width * height }, (_, i) => ((data[i * 4 + 3] ?? 0) > 127 ? 1 : 0));
  };

  const radius = Math.max(2, Math.round(height / 22));
  const light = (mask: Float32Array) => {
    const relief = inflate(mask, width, height, radius);
    const reliefAt = (x: number, y: number) => at(relief, clamp(y, 0, height - 1) * width + clamp(x, 0, width - 1));

    return Float32Array.from(mask, (_, i) => {
      const x = i % width;
      const y = Math.floor(i / width);
      const slopeX = (reliefAt(x + 1, y) - reliefAt(x - 1, y)) * radius;
      const slopeY = (reliefAt(x, y + 1) - reliefAt(x, y - 1)) * radius;

      return clamp(0.34 + slopeX * 0.75 + slopeY * 0.95 + (noise(x * 0.35, y * 0.14) - 0.5) * 0.2);
    });
  };

  const cut = (mask: Float32Array, tones: Float32Array): Shape => ({
    width,
    height,
    tones: tones.map((tone, i) => (at(mask, i) === 1 ? tone : EMPTY)),
  });

  const far = cover(outline.far);
  const body = cover(outline.body);
  const coat = light(body);

  return {
    // The body shades the far legs, which sets them apart from the near ones.
    far: cut(far, light(far).map((tone) => tone * 0.42)),
    body: cut(body, coat),
    collar: cut(cover(outline.collar), coat),
  };
};
