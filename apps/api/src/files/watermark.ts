import type { OverlayOptions } from 'sharp';

/**
 * The shop's mark on item photo copies (ADR-079): "——— L & G ———" running from the bottom
 * left to the top right, once through the middle and twice, much fainter, beside it. The
 * letters are drawn as paths, not text, so the result does not depend on fonts installed on
 * the server. A light halo under a grey line keeps it readable on white and dark photos.
 */
const LINES = 'M-495 0 H-205 M205 0 H495';

const LETTERS = [
  // L
  'M395 22 V78 H427',
  // &
  'M524 78 L487 39 C478 30 483 21 496 21 C509 21 513 33 501 42 L489 50 C474 61 479 79 497 79 C511 79 520 68 524 55',
  // G
  'M612 31 C606 24 599 21 590 21 C574 21 564 34 564 50 C564 66 574 79 590 79 C599 79 607 76 612 72 V52 H593',
].join(' ');

/** How much larger the letters are drawn than the units of the lines. */
const LETTER_SCALE = 1.5;

/** The three passes: distance from the diagonal and length, both as parts of the side. */
const PASSES = [
  { offset: -0.3, length: 0.75, opacity: 0.07 },
  { offset: 0, length: 1.1, opacity: 0.19 },
  { offset: 0.3, length: 0.75, opacity: 0.07 },
];

/** The overlay for a square photo of `side` pixels. */
export function watermarkFor(side: number): OverlayOptions {
  // Small copies get heavier strokes, or the mark would disappear.
  const stroke = side <= 200 ? 10 : 6;

  const marks = PASSES.map(({ offset, length, opacity }) => {
    const path = (d: string, color: string, width: number, alpha: number) =>
      `<path d="${d}" fill="none" stroke="${color}" stroke-opacity="${alpha}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
    const layer = (color: string, extra: number, alpha: number) =>
      path(LINES, color, stroke + extra, alpha) +
      `<g transform="scale(${LETTER_SCALE}) translate(-503 -50)">${path(LETTERS, color, (stroke + extra) / LETTER_SCALE, alpha)}</g>`;
    // The mark is 1000 units long; it is placed at the centre, turned 45° and shifted aside.
    const scale = (side * length) / 1000;

    return `<g transform="translate(${side / 2} ${side / 2}) rotate(-45) translate(0 ${side * offset}) scale(${scale})">${layer('#ffffff', 6, opacity)}${layer('#4b5563', 0, opacity * 1.15)}</g>`;
  }).join('');

  return {
    input: Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${side}" height="${side}">${marks}</svg>`,
    ),
    left: 0,
    top: 0,
  };
}
