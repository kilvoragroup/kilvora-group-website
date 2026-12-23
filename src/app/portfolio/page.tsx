import Image from "next/image";

import { Hero } from "@/components/hero";
import { Section } from "@/components/section";
import { getContent } from "@/content";
import { pageMetadata } from "@/lib/metadata";

const { portfolio } = getContent();

export const metadata = pageMetadata({
  title: portfolio.page.title,
  description: portfolio.page.intro,
  path: "/portfolio",
});

/**
 * Portfólio de websites (WC-PORTFOLIO), separado do produto Kilvora HCM. Só projectos com
 * autorização de utilização registada (`publishedProjects`); sem métricas nem testemunhos.
 */
export default function PortfolioPage() {
  const { portfolio: content } = getContent();
  const { page, projects } = content;

  return (
    <>
      <Hero eyebrow="Websites" title={page.title} description={page.intro} />
      <Section id="projectos" title={page.title}>
        {projects.length === 0 ? (
          <p className="max-w-prose" data-testid="portfolio-vazio">
            {page.empty}
          </p>
        ) : (
          <ul className="grid gap-10">
            {projects.map((project) => (
              <li key={project.id} className="grid gap-6 lg:grid-cols-2">
                <div>
                  <h3 className="text-heading font-semibold">{project.client}</h3>
                  <p className="text-muted-foreground mt-1">
                    {project.sector} · {project.market}
                  </p>
                  <p className="mt-4 text-pretty">{project.description}</p>
                  <ul className="text-muted-foreground mt-4 space-y-1 text-sm">
                    {project.scope.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                  <a
                    href={project.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary mt-4 inline-block font-semibold underline underline-offset-4"
                  >
                    {page.visit}
                    <span className="sr-only"> {project.client} (abre noutro separador)</span>
                  </a>
                </div>
                <div className="flex items-end gap-4">
                  {project.images.map((image) => (
                    <Image
                      key={image.src}
                      src={image.src}
                      alt={image.alt}
                      width={image.width}
                      height={image.height}
                      sizes={image.device === "mobile" ? "25vw" : "(min-width: 1024px) 40vw, 75vw"}
                      className={`border-border h-auto rounded-lg border ${image.device === "mobile" ? "w-1/4" : "w-3/4"}`}
                    />
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}
