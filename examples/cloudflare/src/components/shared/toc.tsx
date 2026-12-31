import "./toc.css";

/** 見出しの一覧。サーバーだけで描く。 */
export const Toc = ({ headings }: { headings: { slug: string; text: string }[] }) => (
  <nav class="toc">
    <ul>
      {headings.map((h) => (
        <li>
          <a href={`#${h.slug}`}>{h.text}</a>
        </li>
      ))}
    </ul>
  </nav>
);
