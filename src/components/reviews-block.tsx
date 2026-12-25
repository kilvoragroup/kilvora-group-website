import { Section } from "@/components/section";
import { Stars } from "@/components/stars";
import { site } from "@/config/site";
import { productLabels, webPremium } from "@/content/web-premium";
import { resolve, type Text } from "@/content/types";
import type { WebProduct } from "@/domain/web/premium";
import { getPublicReviews } from "@/services/web/public-content";

const t = (value: Text) => resolve(value, site.locale) as string;

/**
 * Avaliações publicadas (moderadas, com autorização expressa). Sem avaliações publicadas a
 * secção não é apresentada: nunca há testemunhos, médias ou estrelas fictícios.
 */
export async function ReviewsBlock({
  product,
  id = "avaliacoes",
  tone = "default",
}: {
  product: WebProduct | "todos";
  id?: string;
  tone?: "default" | "muted";
}) {
  const summary = await getPublicReviews(product);
  if (summary.count === 0 || summary.items.length === 0) return null;
  const s = webPremium.reviews;
  return (
    <Section id={id} tone={tone} title={t(s.title)}>
      <div className="mb-8 flex flex-wrap items-center gap-4" data-testid="reviews-summary">
        {summary.average !== null && (
          <>
            <span className="text-4xl font-semibold">{summary.average.toFixed(1)}</span>
            <Stars
              value={summary.average}
              label={s.stars(Math.round(summary.average))}
              className="text-xl"
            />
          </>
        )}
        <span className="text-muted-foreground text-sm">
          {summary.count} {t(s.count)}
        </span>
      </div>
      <ul className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {summary.items.map((review) => (
          <li key={review.id} className="border-border bg-background rounded-xl border p-6">
            <Stars value={review.rating} label={s.stars(review.rating)} />
            <blockquote className="mt-3 text-pretty">«{review.comment}»</blockquote>
            <p className="mt-4 text-sm font-semibold">
              {review.displayName}
              {review.company && (
                <span className="text-muted-foreground font-normal"> · {review.company}</span>
              )}
            </p>
            {product === "todos" && (
              <p className="text-muted-foreground text-xs">{productLabels[review.product]}</p>
            )}
            {review.response && (
              <div className="border-gold mt-4 border-l-2 pl-3 text-sm">
                <p className="font-semibold">{s.response}</p>
                <p className="text-muted-foreground mt-1">{review.response}</p>
              </div>
            )}
          </li>
        ))}
      </ul>
      <p className="text-muted-foreground mt-6 max-w-prose text-xs">{t(s.note)}</p>
    </Section>
  );
}
