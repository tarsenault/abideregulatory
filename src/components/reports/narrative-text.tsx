import type { ReactNode } from "react";

// Renders the summary's light structure: "## " headings and "- " bullet lists.
export function NarrativeText({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  let bullets: string[] = [];
  const flush = () => {
    if (bullets.length === 0) return;
    blocks.push(
      <ul key={`ul-${blocks.length}`} className="flex list-disc flex-col gap-1.5 pl-5">
        {bullets.map((b, i) => (
          <li key={i}>{b}</li>
        ))}
      </ul>,
    );
    bullets = [];
  };
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (line.startsWith("- ")) {
      bullets.push(line.slice(2));
      continue;
    }
    flush();
    if (!line) continue;
    if (line.startsWith("## ")) {
      blocks.push(
        <h3 key={`h-${blocks.length}`} className="mt-4 text-lg font-normal tracking-[-0.01em] text-ink first:mt-0">
          {line.slice(3)}
        </h3>,
      );
    } else {
      blocks.push(<p key={`p-${blocks.length}`}>{line}</p>);
    }
  }
  flush();
  return <div className="flex flex-col gap-3 text-pretty text-[15px] leading-relaxed text-ink-soft">{blocks}</div>;
}
