// Tiny bridge to return a captured signature storage path from the
// full-screen signature route back to the feedback screen.
let handler: ((path: string) => void) | null = null;

export function setSignatureHandler(fn: (path: string) => void) {
  handler = fn;
}

export function resolveSignature(path: string) {
  if (handler) {
    handler(path);
    handler = null;
  }
}
