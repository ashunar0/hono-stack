export const NAME_MAX_LENGTH = 20;

/** フォームの名前を取り出す。不正なら undefined。 */
export function parseName(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const name = value.trim();
  return name.length >= 1 && name.length <= NAME_MAX_LENGTH ? name : undefined;
}
