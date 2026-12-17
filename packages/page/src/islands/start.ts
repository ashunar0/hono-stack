/** 島を起動する条件。島のファイルに `export const start` で書く。省略すると load。 */
export const STARTS = ["load", "idle", "visible"] as const;

export type Start = (typeof STARTS)[number];
