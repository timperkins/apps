// Tim: the picture on a game's card should be big and show the game's story. It doesn't have to be a real
// moment from the game: Bauk, bauk! is your farmer holding a basket of eggs.
// To give a game a scene, add `scenes/<game id>.webp` (960x640). Nothing else to change:
// a game without one keeps its small picture from registry.ts.
const files = import.meta.glob<string>('./scenes/*.webp', { eager: true, query: '?url', import: 'default' });

export const sceneFor = (id: string): string | undefined => files[`./scenes/${id}.webp`];
