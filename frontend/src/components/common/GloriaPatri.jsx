export const GLORIA_PATRI_TEXT =
  'Kunnia Isälle ja Pojalle ja Pyhälle Hengelle,\nniin kuin oli alussa, nyt on ja aina, iankaikkisesta iankaikkiseen. Aamen.';

/**
 * Splits Gloria Patri text into the agreed two-line layout: line 1 ends after
 * "Hengelle," and line 2 starts with "niin kuin".
 */
export function splitGloriaPatri(text) {
  return String(text || GLORIA_PATRI_TEXT)
    .replace(/,\s*niin kuin/, ',\nniin kuin')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

/**
 * Shared Gloria Patri renderer. Pass the page's psalm text classes via className
 * so the Gloria uses the same font and size as the psalm it follows.
 */
export default function GloriaPatri({ text, className = '', testId }) {
  return (
    <div className={className} data-testid={testId}>
      {splitGloriaPatri(text).map((line, idx) => (
        <p key={idx}>{line}</p>
      ))}
    </div>
  );
}
