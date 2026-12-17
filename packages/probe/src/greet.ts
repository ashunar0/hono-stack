export type Greeting = { name: string };

export function greet({ name }: Greeting): string {
  return `hello, ${name}`;
}
