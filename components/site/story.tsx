import Link from "next/link";
import { casePath } from "@/content/projects/catalog-types";
import { mustFind } from "./feature";
import { ProjectLinks } from "./links";
import { Shot } from "./shot";
import { StoryFrame } from "./story-frame";

type StoryProps = {
  slug: string;
  text: string;
  /** `picture` counts within the project's own `assets`; the opening step always shows the cover. */
  steps: readonly { picture: number; title: string; text: string }[];
};

export function Story({ slug, text, steps }: StoryProps) {
  const project = mustFind(slug);
  const pictures = [project.cover, ...steps.map(({ picture }) => project.assets[picture])];
  const shot = (i: number, sizes: string, decorative: boolean) => <Shot asset={pictures[i]} title={project.title} kind={project.kind} sizes={sizes} decorative={decorative} />;
  return (
    <article className="story" data-morph>
      <StoryFrame pictures={pictures.map((_, i) => shot(i, "(max-width: 860px) 1px, 60vw", true))}>
        <div data-step className="story-open">
          <div className="story-own">{shot(0, "100vw", false)}</div>
          <h3><Link href={casePath(slug)}>{project.title}</Link></h3>
          <p className="feature-kind">{project.kind}. {project.role}, {project.teamContext.toLowerCase()}.</p>
          <p>{text}</p>
          <p className="stack">{project.stack.slice(0, 5).join(", ")}</p>
          <ProjectLinks project={project} />
        </div>
        {steps.map((step, i) => (
          <div data-step key={step.title}>
            <div className="story-own">{shot(i + 1, "100vw", false)}</div>
            <h4>{step.title}</h4>
            <p>{step.text}</p>
            {/* The shared frame is hidden from screen readers, so its picture is described here. */}
            <p className="sr-only story-says">Picture: {pictures[i + 1]?.alt}.</p>
          </div>
        ))}
      </StoryFrame>
    </article>
  );
}
