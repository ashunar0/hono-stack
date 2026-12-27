import { useState } from "hono/jsx";
import "./counter.css";

/** Durable Object の数を表示し、ボタンで 1 増やす島。 */
export default function Counter({ name, initial }: { name: string; initial: number }) {
  const [count, setCount] = useState(initial);
  const increment = async () => {
    const res = await fetch(`/api/counter/${name}`, { method: "POST" });
    setCount(((await res.json()) as { count: number }).count);
  };
  return (
    <div class="counter">
      <output>{count}</output>
      <button type="button" onClick={increment}>
        増やす
      </button>
    </div>
  );
}
