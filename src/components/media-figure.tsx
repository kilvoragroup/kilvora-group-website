import { type MediaAsset, mediaSrc, mediaSrcSet } from "@/config/media";
import { getContent } from "@/content";
import { cx } from "@/lib/cx";

type PictureProps = {
  asset: MediaAsset;
  /** Largura apresentada (atributo `sizes`). */
  sizes: string;
  /** Imagem acima da dobra: carregamento prioritário. */
  priority?: boolean;
  className?: string;
};

/** `<picture>` AVIF → WebP, com dimensões declaradas (sem saltos de layout) e carregamento diferido. */
export function MediaPicture({ asset, sizes, priority = false, className }: PictureProps) {
  return (
    <picture>
      <source type="image/avif" srcSet={mediaSrcSet(asset, "avif")} sizes={sizes} />
      <source type="image/webp" srcSet={mediaSrcSet(asset, "webp")} sizes={sizes} />
      <img
        src={mediaSrc(asset, asset.widths[asset.widths.length - 1], "webp")}
        width={asset.width}
        height={asset.height}
        alt={asset.alt}
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : "auto"}
        decoding="async"
        className={className}
      />
    </picture>
  );
}

/**
 * Figura com moldura e legenda. Imagens ilustrativas são SEMPRE assinaladas como tal
 * («Imagem ilustrativa» + nota de dados fictícios), qualquer que seja a legenda.
 */
export function MediaFigure({
  asset,
  caption,
  sizes = "(min-width: 1024px) 50vw, 100vw",
  className,
}: {
  asset: MediaAsset;
  caption?: string;
  sizes?: string;
  className?: string;
}) {
  const { common } = getContent();
  const illustrative = asset.kind === "ilustrativa";
  return (
    <figure className={cx("group", className)}>
      <div className="border-border bg-surface shadow-raised relative overflow-hidden rounded-xl border">
        <MediaPicture asset={asset} sizes={sizes} className="block h-auto w-full" />
        {illustrative && (
          <span className="bg-inverse/85 text-inverse-foreground absolute top-3 left-3 rounded-full px-2.5 py-1 text-xs font-semibold">
            {common.media.illustrative}
          </span>
        )}
      </div>
      {(caption || illustrative) && (
        <figcaption className="text-muted-foreground mt-3 text-sm text-pretty">
          {caption && <span className="text-foreground font-medium">{caption}. </span>}
          {illustrative && common.media.illustrativeHint}
        </figcaption>
      )}
    </figure>
  );
}
