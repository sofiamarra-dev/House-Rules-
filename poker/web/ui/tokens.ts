// Lê os valores oficiais do tokens.css, para o 3D e o canvas nunca terem cor solta.
export const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();
export const NPCS = ['vera', 'otto', 'nina', 'bruno', 'iris'] as const;
