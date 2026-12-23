import type { Effect } from '../replay/events.ts';
const files = import.meta.glob<string>('../assets/icons/*.svg', { query: '?raw', import: 'default', eager: true });
/** SVG com currentColor: a cor vem de quem usa (âmbar na coluna, --ink na carta). */
export const icon = (e: Effect) => files[`../assets/icons/${e}.svg`];
