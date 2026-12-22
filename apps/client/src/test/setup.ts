// Vitest setup for component tests (jsdom environment — see vite.config.ts).
// Imported once before the suite via `test.setupFiles`.
import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

// Unmount any rendered React tree after each test so the jsdom document does not
// leak nodes (or attached <audio> elements) between tests.
afterEach(() => {
  cleanup();
});

// jsdom has no canvas backend: getContext() logs "Not implemented" and returns
// nothing. The scene's procedural textures (scenes/materials.ts) are drawn at
// import time and already tolerate a missing context, so answer null quietly.
if (typeof HTMLCanvasElement !== 'undefined') {
  HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext;
}
