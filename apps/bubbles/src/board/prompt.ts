// The picture prompt, shared by the server route that draws and the tests.

/** Pictures drawn in another style are redrawn in this one. */
export const ART_STYLE = 'flat';

export function artPrompt(name: string, description?: string): string {
  return [
    description
      ? `A flat vector cartoon illustration of: ${description}. It stands for "${name}", a category of things to do in someone's life.`
      : `A flat vector cartoon illustration of one simple object that represents "${name}", as a category of things to do in someone's life.`,
    'Clean modern flat style like a stock vector icon: bold solid colours, simple geometric shapes, crisp edges, a few flat darker and lighter tones for shading and highlights, no outlines, no gradients, no texture.',
    'Strong contrast and a clear, recognisable silhouette that reads well at a small size. One subject, seen straight on, centred, filling most of a square frame, in its natural proportions.',
    'Isolated on a plain pure white background with no shadow, ground or frame. No text, letters or numbers.',
  ].join(' ');
}
