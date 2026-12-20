// The picture prompt, shared by the server route that draws and the tests.

/** Pictures drawn in another style are redrawn in this one. */
export const ART_STYLE = 'watercolor';

export function artPrompt(name: string, description?: string): string {
  return [
    description
      ? `A tiny, cute watercolor painting of: ${description}. It stands for "${name}", a category of things to do in someone's life.`
      : `A tiny, cute watercolor painting of one simple object that represents "${name}", as a category of things to do in someone's life.`,
    'Soft loose brushstrokes, gentle translucent washes of muted warm colours, a few delicate fine ink lines, charming and storybook-like.',
    'Simple and readable at a very small size: one subject with a clear silhouette, centred, filling most of the frame.',
    'Isolated on a plain pure white background with no paper texture, shadow or frame. No text, letters or numbers.',
  ].join(' ');
}
