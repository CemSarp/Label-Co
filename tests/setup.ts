import '@testing-library/jest-dom/vitest';

if (typeof HTMLCanvasElement !== 'undefined') {
  // JSDOM does not implement WebGL canvas contexts; return null cleanly so Scene3DShell uses its 2D fallback in unit tests
  HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext'];
}
