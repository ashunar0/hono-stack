import { button } from "@/content/handson/button";
import type { Handson } from "./type";

const handsonList: Handson[] = [button];

export function getHandsonList(): Handson[] {
  return handsonList;
}

export function findHandson(slug: string): Handson | undefined {
  return handsonList.find((handson) => handson.slug === slug);
}
