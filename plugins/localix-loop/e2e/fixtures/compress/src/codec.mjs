// A lossless codec for text. compress(bytes) and decompress(packed) both take and return a
// Uint8Array, and decompress(compress(x)) must equal x. Only plain JavaScript in src/: no
// imports from outside src/, no built-in compression.

export function compress(bytes) {
  return bytes
}

export function decompress(packed) {
  return packed
}
