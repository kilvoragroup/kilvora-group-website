import { ACADEMY_VIDEO_FILE, parseRange, VIDEO_MIME } from "@/domain/web/media-upload";
import { canReadAcademyVideo } from "@/lib/media-store/academy-access";
import {
  academyVideoSize,
  localAcademyStore,
  readAcademyVideo,
} from "@/lib/media-store/academy-local";

/**
 * WEB-PREMIUM-04.R1 — Entrega de vídeos próprios importados localmente (adaptador opt-in).
 *
 * Autoriza pelo estado actual do registo (`canReadAcademyVideo`), também em pedidos `Range`.
 * Sem autorização ou sem ficheiro → 404 neutro (não revela rascunhos nem ficheiros órfãos).
 * Com o adaptador desligado (qualquer ambiente alojado) a rota responde sempre 404.
 */

const notFound = () =>
  new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });

export async function GET(
  request: Request,
  ctx: RouteContext<"/media/academia/[file]">,
): Promise<Response> {
  const store = localAcademyStore();
  if (!store) return notFound();
  const { file } = await ctx.params;
  if (!ACADEMY_VIDEO_FILE.test(file)) return notFound();
  const access = await canReadAcademyVideo(`/media/academia/${file}`);
  if (!access) return notFound();
  const size = await academyVideoSize(store, file);
  if (size === null) return notFound();

  const headers = new Headers({
    "Content-Type": file.endsWith(".webm") ? VIDEO_MIME.webm : VIDEO_MIME.mp4,
    "Accept-Ranges": "bytes",
    "Cache-Control":
      access === "public" ? "public, max-age=0, must-revalidate" : "private, no-store",
    "Content-Disposition": "inline",
  });
  const range = parseRange(request.headers.get("range"), size);
  if (range === "unsatisfiable") {
    headers.set("Content-Range", `bytes */${size}`);
    return new Response(null, { status: 416, headers });
  }
  const span = range ?? { start: 0, end: size - 1 };
  headers.set("Content-Length", String(span.end - span.start + 1));
  if (range) headers.set("Content-Range", `bytes ${span.start}-${span.end}/${size}`);
  return new Response(readAcademyVideo(store, file, span), {
    status: range ? 206 : 200,
    headers,
  });
}
