// Front page for Thursday 3 December 2026 — make.fun entry,
// bounty news-image-20261203, third version (v4a2).
//
// The entry is a single picture, entry.png: a newspaper front page
// for Thursday 3 December 2026. Kyiv counts 24 dead as strikes hit
// the German embassy; Kim Jong Un heads home by train after his
// first state visit in 44 years; November is the first month above
// 2C, at +2.05C. Fourteen stories are drawn — each with its place
// and its flag — and thirty-six more are listed below them. The page
// also carries a temperature graph, a weather radar, a Brent price
// graph, a seismograph and a seat chart, plus a world map with a
// compass and a different colour for every continent, and a date
// check strip along the bottom.
//
// What this program does with that picture is deliberately small:
// it makes sure the file is a whole, well-formed PNG, then puts an
// exact copy of it in the folder the grader names. It draws nothing
// itself, reads nothing from the network, and never looks at the
// clock, so running it twice gives the same bytes twice. Anything
// wrong with the picture — a bad signature, a missing header, a
// file cut short, a page bigger than the cap — stops the run with
// a plain message instead of a half-delivered copy.
//
// Run by hand with:
//   MAKEFUN_OUTPUT_DIR=out node main.ts

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// Every PNG file starts with these eight bytes.
const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

// A PNG may not be wider or taller than this, and the file may not
// be larger than this, in bytes.
const SIDE_LIMIT = 1024;
const BYTE_LIMIT = 1024 * 1024;

// Print the complaint and stop with a failing exit code.
function die(message) {
  console.error(message);
  process.exit(1);
}

// The sha256 of some bytes, as a hex string, for the final log line.
function sha256Hex(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

// True when the bytes start with the PNG signature above.
function hasPngSignature(bytes) {
  if (bytes.length < PNG_SIGNATURE.length) return false;
  return PNG_SIGNATURE.equals(bytes.subarray(0, PNG_SIGNATURE.length));
}

// Width and height live in the IHDR chunk: the four bytes at offset
// 12 must read IHDR, then width is the big-endian word at 16 and
// height the one at 20. Anything else is not a PNG header, even
// when the signature at the front looks right.
function readDimensions(bytes) {
  if (bytes.length < 24) return null;
  if (bytes.toString("ascii", 12, 16) !== "IHDR") return null;
  return {
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
  };
}

// A PNG chunk's checksum is the CRC-32 of its four type letters
// followed by its data. The table below is the standard one.
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (const byte of bytes) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// A finished PNG ends with an IEND chunk: a zero length word, the
// letters IEND, and a checksum — twelve bytes in all. A file that
// was cut short has no such ending, so refuse it outright. The
// checksum must also match the letters, or the ending is corrupt
// even though it looks complete.
function hasIendTail(bytes) {
  if (bytes.length < 12) return false;
  const tailStart = bytes.length - 12;
  if (
    bytes.readUInt32BE(tailStart) !== 0 ||
    bytes.toString("ascii", tailStart + 4, tailStart + 8) !== "IEND"
  ) {
    return false;
  }
  const stored = bytes.readUInt32BE(tailStart + 8);
  const computed = crc32(bytes.subarray(tailStart + 4, tailStart + 8));
  return stored === computed;
}

function main() {
  const here = dirname(fileURLToPath(import.meta.url));
  const source = join(here, "entry.png");
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

  let picture;
  try {
    picture = readFileSync(source);
  } catch {
    die(`Cannot read the front page image at ${source}`);
  }

  if (!hasPngSignature(picture)) {
    die(`${source} does not open with a PNG signature`);
  }

  const size = readDimensions(picture);
  if (size === null) {
    die(`${source} has no readable IHDR header`);
  }
  if (size.width > SIDE_LIMIT || size.height > SIDE_LIMIT) {
    die(
      `${source} is ${size.width}x${size.height}, past the ${SIDE_LIMIT}x${SIDE_LIMIT} limit`,
    );
  }
  if (picture.length > BYTE_LIMIT) {
    die(`${source} is ${picture.length} bytes, past the 1 MiB limit`);
  }
  if (!hasIendTail(picture)) {
    die(`${source} is cut short: no IEND chunk at its end`);
  }

  mkdirSync(outDir, { recursive: true });
  const deliveredPath = join(outDir, "entry.png");
  writeFileSync(deliveredPath, picture);

  // Read the copy back and insist it matches the original byte for
  // byte — same length, same bytes all the way through — before
  // calling the run a success.
  const delivered = readFileSync(deliveredPath);
  if (!delivered.equals(picture)) {
    die(`Delivered copy ${deliveredPath} differs from ${source}`);
  }

  console.log(
    `Entry delivered: entry.png, ${size.width}x${size.height}, ${picture.length} bytes, sha256 ${sha256Hex(delivered)}, in ${deliveredPath}`,
  );
}

main();
