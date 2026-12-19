// The picture prompt, shared by the server route that draws and the tests.
export function artPrompt(name: string, description?: string): string {
  return [
    description
      ? `A single cute, simple cartoon icon of: ${description}. It stands for "${name}", a category of things to do in someone's life.`
      : `A single cute, simple cartoon icon that represents "${name}", as a category of things to do in someone's life.`,
    'Friendly sticker style: bold rounded shapes, thick soft dark outline, flat warm muted colours.',
    'One object or scene, centred, filling most of the frame.',
    'Plain pure white background. No text, letters, numbers or borders.',
  ].join(' ');
}
