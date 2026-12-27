export type Translate = (cn: string, en: string) => string;
export const dayText = (s: string) => s?.replace(/^(....)(..)(..)$/, "$1.$2.$3");
export const clock = (s: string) => s.slice(0, 2) + ":" + s.slice(2);
