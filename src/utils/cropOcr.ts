import { CropRect } from '../types';

/**
 * Renders the rotated & cropped rectangle from a source image Data URL onto an offscreen canvas
 * capped at maxEdge px (768px default) for crisp, fast server-side CLIP visual matching.
 */
export async function renderCroppedDataUrl(
  sourceDataUrl: string,
  crop: CropRect,
  rotationDeg: number,
  maxEdge = 768
): Promise<string> {
  const img = await loadHtmlImage(sourceDataUrl);
  const rot = ((rotationDeg % 360) + 360) % 360;

  // Step 1: Rotate full image onto an intermediate canvas so crop coordinates match what the user sees
  const rotW = rot === 90 || rot === 270 ? img.naturalHeight : img.naturalWidth;
  const rotH = rot === 90 || rot === 270 ? img.naturalWidth : img.naturalHeight;

  const fullCanvas = document.createElement('canvas');
  fullCanvas.width = rotW;
  fullCanvas.height = rotH;
  const fCtx = fullCanvas.getContext('2d');
  if (!fCtx) throw new Error('Canvas 2D context unavailable');

  fCtx.save();
  fCtx.translate(rotW / 2, rotH / 2);
  fCtx.rotate((rot * Math.PI) / 180);
  fCtx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
  fCtx.restore();

  // Step 2: Slice normalized crop rectangle
  const sx = Math.max(0, Math.round(crop.x * rotW));
  const sy = Math.max(0, Math.round(crop.y * rotH));
  const sw = Math.max(32, Math.min(rotW - sx, Math.round(crop.width * rotW)));
  const sh = Math.max(32, Math.min(rotH - sy, Math.round(crop.height * rotH)));

  const scale = Math.min(1, maxEdge / Math.max(sw, sh));
  const outW = Math.max(64, Math.round(sw * scale));
  const outH = Math.max(64, Math.round(sh * scale));

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const oCtx = outCanvas.getContext('2d');
  if (!oCtx) throw new Error('Output canvas unavailable');

  oCtx.drawImage(fullCanvas, sx, sy, sw, sh, 0, 0, outW, outH);
  return outCanvas.toDataURL('image/jpeg', 0.88);
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image'));
    img.src = src;
  });
}

const KNOWN_TEXT_BRANDS = [
  'nike',
  'adidas',
  'carhartt',
  'patagonia',
  'north face',
  'arcteryx',
  "arc'teryx",
  'champion',
  'levis',
  "levi's",
  'ralph lauren',
  'polo',
  'lululemon',
  'stussy',
  'supreme',
  'harley davidson',
  'pendleton',
  'filson',
  'barbour',
  'll bean',
  'burberry',
  'coach',
  'dooney',
  'dr martens',
  'birkenstock',
  'new balance',
  'red wing',
  'nintendo',
  'sony',
  'canon',
  'nikon',
  'olympus',
  'minolta',
  'pentax',
  'fujifilm',
  'pyrex',
  'corningware',
  'fire king',
  'le creuset',
  'seiko',
  'casio',
  'playstation',
  'gameboy',
  'game boy',
  'super nintendo',
  'sega',
  'atari',
  'jordan',
  'salomon',
  'hoka',
];

function rotateDataUrlQuick(dataUrl: string, deg: number): Promise<string> {
  return renderCroppedDataUrl(dataUrl, { x: 0, y: 0, width: 1, height: 1 }, deg, 480);
}

/**
 * Cleanly extracts brand words, vintage tag makers (Brockum, Giant, Screen Stars, Beefy-T, Liquid Blue),
 * Made in USA cues, copyright years, RN#/WPL# numbers, and model codes across 1–5 rapid-fire angles.
 */
export async function extractCleanCropText(
  croppedDataUrl: string,
  optionalTagDataUrl?: string | null,
  extraDataUrls: string[] = []
): Promise<{ ocrText: string; detectedRn?: string }> {
  try {
    const { createWorker } = await import('tesseract.js');
    const worker = await createWorker('eng');
    try {
      const candidates: Array<{ text: string; score: number }> = [];
      const rawChunks: string[] = [];

      const evalText = (raw: string): { clean: string; score: number } => {
        const lines = raw
          .split(/\r?\n/)
          .map((l) => l.replace(/[^a-zA-Z0-9\s#'&/.-]/g, ' ').replace(/\s+/g, ' ').trim())
          .filter(Boolean);

        const tokens: string[] = [];
        let score = 0;

        for (const line of lines) {
          const lower = line.toLowerCase();
          for (const b of KNOWN_TEXT_BRANDS) {
            if (lower.includes(b)) score += 35;
          }
          // High-signal vintage tag / era / origin phrases
          if (
            /\b(brockum|giant|screen\s*stars|liquid\s*blue|winterland|beefy|tultex|murina|anvil|wild\s*oats|tennessee\s*river|made\s+in\s+u\.?s\.?a|single\s+stitch|reverse\s+weave|19[7-9]\d|rn\s*#?\s*\d{4,6}|wpl\s*#?\s*\d{3,6})\b/i.test(
              lower
            )
          ) {
            score += 45;
          }

          // Model number patterns like AE-1, WM-F10, J97, 501, NUS-005, 443
          const modelMatches = line.match(/\b(?:[A-Z]{1,4}-?[0-9]{1,5}[A-Z]?|[0-9]{3,4}[A-Z]?)\b/g);
          if (modelMatches) {
            score += modelMatches.length * 10;
          }

          for (const word of line.split(/\s+/)) {
            if (word.length < 2 || word.length > 22) continue;
            const alphaRatio = (word.match(/[a-zA-Z0-9]/g) || []).length / word.length;
            if (alphaRatio < 0.78) continue;
            if (word.length === 2 && !/^[A-Z0-9]{2}$/.test(word) && !/^(in|of|by|rn)$/i.test(word)) continue;
            const hasVowelOrDigit = /[aeiouyAEIOUY0-9]/.test(word);
            if (!hasVowelOrDigit && word.length > 3 && !/^(usa|wpl)$/i.test(word)) continue;
            tokens.push(word);
          }
        }

        const deduped = Array.from(new Set(tokens)).slice(0, 12);
        if (deduped.length >= 1) score += deduped.length * 4;
        return { clean: deduped.join(' '), score };
      };

      // Pass 1: Primary upright crop (0°)
      const r0 = await worker.recognize(croppedDataUrl);
      const raw0 = r0.data.text || '';
      rawChunks.push(raw0);
      const conf0 = r0.data.confidence || 0;
      const e0 = evalText(raw0);
      if (conf0 >= 48 || e0.score >= 30) {
        candidates.push({ text: e0.clean, score: e0.score + Math.round(conf0 * 0.3) });
      }

      // Pass 2: If upright primary had weak text & no extra angles, check 90°/270° (catches sideways Nike tees!)
      if ((!candidates.length || candidates[0].score < 35) && extraDataUrls.length === 0) {
        const [rot90, rot270] = await Promise.all([
          rotateDataUrlQuick(croppedDataUrl, 90),
          rotateDataUrlQuick(croppedDataUrl, 270),
        ]);
        const r90 = await worker.recognize(rot90);
        rawChunks.push(r90.data.text || '');
        const e90 = evalText(r90.data.text || '');
        if ((r90.data.confidence || 0) >= 48 || e90.score >= 30) {
          candidates.push({ text: e90.clean, score: e90.score + Math.round((r90.data.confidence || 0) * 0.3) });
        }
        if (!candidates.some((c) => c.score >= 45)) {
          const r270 = await worker.recognize(rot270);
          rawChunks.push(r270.data.text || '');
          const e270 = evalText(r270.data.text || '');
          if ((r270.data.confidence || 0) >= 48 || e270.score >= 30) {
            candidates.push({ text: e270.clean, score: e270.score + Math.round((r270.data.confidence || 0) * 0.3) });
          }
        }
      }

      // Pass 3: Scan optional tag photo + any Same-Item Rapid-Fire extra angles (tag, back print, stitch, care label!)
      const extraAnglesToRead = [
        ...(optionalTagDataUrl ? [optionalTagDataUrl] : []),
        ...extraDataUrls.slice(0, 3),
      ];
      for (const angleImg of extraAnglesToRead) {
        const rExtra = await worker.recognize(angleImg);
        const rawE = rExtra.data.text || '';
        rawChunks.push(rawE);
        const eExtra = evalText(rawE);
        if (eExtra.clean && (eExtra.score >= 22 || (rExtra.data.confidence || 0) >= 48)) {
          candidates.push({ text: eExtra.clean, score: eExtra.score + 20 });
        }
      }

      candidates.sort((a, b) => b.score - a.score);
      // Merge top 2 distinct angle OCR snippets (e.g. Front graphic + Neck tag!) cleanly
      const mergedWords: string[] = [];
      for (const c of candidates.slice(0, 2)) {
        if (c.score < 22) continue;
        for (const w of c.text.split(/\s+/)) {
          if (!mergedWords.some((x) => x.toLowerCase() === w.toLowerCase())) {
            mergedWords.push(w);
          }
        }
      }
      const bestText = mergedWords.slice(0, 14).join(' ');

      const allRaw = rawChunks.join(' ');
      const rnMatch = allRaw.match(/\bRN\s*#?\s*[:.-]?\s*(\d{4,6})\b/i);
      const detectedRn = rnMatch?.[1];

      return { ocrText: bestText, detectedRn };
    } finally {
      await worker.terminate();
    }
  } catch {
    return { ocrText: '' };
  }
}
