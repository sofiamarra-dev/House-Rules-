// Lê os valores oficiais do tokens.css, para o 3D e o canvas nunca terem cor solta.
export const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();
/** Quem senta em cada lugar, em sentido horário. O assento 0 é o jogador. */
export const SEAT_NAMES = ['you', 'otto', 'nina', 'iris'] as const;
