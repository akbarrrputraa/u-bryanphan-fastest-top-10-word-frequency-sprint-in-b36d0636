import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';

// Fastest top-10 word frequency in Node.
//
// One pass over the raw input bytes: words are runs of lowercase a-z, every
// other byte is a separator. Counts live in a custom open-addressing hash
// table over typed arrays, keyed by an FNV-1a hash of the word plus its
// length, and a hit is only counted after the stored span matches the new
// word byte for byte -- so words crafted to collide under FNV-1a (or any
// other 32-bit hash) are still counted separately, long words included,
// and no string is allocated per occurrence. Only the distinct words are
// visited at the end, keeping the best ten by count descending, then word
// ascending in byte order (for a-z that is plain string order, with a word
// that begins another coming first).

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const files = readdirSync(inDir);
const name = files.find((f) => f.endsWith('.in')) || files[0];
const buf = readFileSync(inDir + '/' + name);
const n = buf.length;

// 262144 slots: the heaviest test holds well under 100k distinct words,
// so the load factor stays low and probing stays short.
const SIZE = 1 << 18;
const MASK = SIZE - 1;
const starts = new Int32Array(SIZE).fill(-1);
const lens = new Int32Array(SIZE);
const counts = new Int32Array(SIZE);
const hashes = new Int32Array(SIZE);
const occupied = new Int32Array(SIZE);
let distinct = 0;

let i = 0;
while (i < n) {
  let c = buf[i];
  while (c < 97 || c > 122) {
    i++;
    if (i >= n) break;
    c = buf[i];
  }
  if (i >= n) break;

  const start = i;
  let h = 2166136261 | 0;
  while (i < n) {
    c = buf[i];
    if (c < 97 || c > 122) break;
    h = Math.imul(h ^ c, 16777619);
    i++;
  }
  const len = i - start;

  let idx = (h ^ (h >>> 13)) & MASK;
  for (;;) {
    const s = starts[idx];
    if (s < 0) {
      starts[idx] = start;
      lens[idx] = len;
      counts[idx] = 1;
      hashes[idx] = h;
      occupied[distinct++] = idx;
      break;
    }
    if (hashes[idx] === h && lens[idx] === len) {
      let same = true;
      for (let j = 0; j < len; j++) {
        if (buf[s + j] !== buf[start + j]) {
          same = false;
          break;
        }
      }
      if (same) {
        counts[idx]++;
        break;
      }
    }
    idx = (idx + 1) & MASK;
  }
}

const bestWords: string[] = [];
const bestCounts: number[] = [];

for (let k = 0; k < distinct; k++) {
  const idx = occupied[k];
  const count = counts[idx];
  if (bestCounts.length === 10 && count < bestCounts[9]) continue;
  const word = buf.toString('latin1', starts[idx], starts[idx] + lens[idx]);
  if (bestCounts.length === 10 && count === bestCounts[9] && word > bestWords[9]) continue;
  let pos = bestCounts.length;
  while (pos > 0) {
    const pc = bestCounts[pos - 1];
    if (pc > count || (pc === count && bestWords[pos - 1] < word)) break;
    pos--;
  }
  bestWords.splice(pos, 0, word);
  bestCounts.splice(pos, 0, count);
  if (bestWords.length > 10) {
    bestWords.length = 10;
    bestCounts.length = 10;
  }
}

let out = '';
for (let k = 0; k < bestWords.length; k++) {
  out += bestWords[k] + ' ' + bestCounts[k] + '\n';
}

const outName = name.endsWith('.in') ? name.slice(0, -3) + '.out' : name + '.out';
try {
  writeFileSync(outDir + '/' + outName, out);
} catch {
  mkdirSync(outDir, { recursive: true });
  writeFileSync(outDir + '/' + outName, out);
}
