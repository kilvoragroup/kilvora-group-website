"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";

import {
  AcademyLibrary,
  type AcademyEntry,
  type AcademyLabels,
} from "@/components/academy-library";
import { MediaPicture } from "@/components/media-figure";
import { youtubeLink } from "@/domain/web/academy-links";
import { MAX_ACADEMY_VIDEO_BYTES, sniffVideo, VIDEO_MIME } from "@/domain/web/media-upload";
import type { AdminMedia } from "@/services/web/types";

import { PORTAL_IDLE, type PortalFormState } from "../../../cliente/_lib/portal-form-state";
import { saveMediaAction } from "../../web-actions";

export type ManagedCard = {
  readonly entry: AcademyEntry;
  readonly record: AdminMedia | null;
  readonly sort: number;
};

export type ManagerLabels = {
  readonly title: string;
  readonly intro: string;
  readonly insert: string;
  readonly manage: string;
  readonly source: string;
  readonly file: string;
  readonly youtube: string;
  readonly choose: string;
  readonly fileHelp: string;
  readonly importing: string;
  readonly imported: string;
  readonly uploadBlocked: string;
  readonly youtubeLabel: string;
  readonly youtubeHelp: string;
  readonly youtubeCheck: string;
  readonly youtubeInvalid: string;
  readonly current: string;
  readonly cover: string;
  readonly fieldTitle: string;
  readonly fieldDescription: string;
  readonly fieldCategory: string;
  readonly fieldProduct: string;
  readonly fieldCaptions: string;
  readonly visibility: string;
  readonly visibilityOptions: Readonly<Record<"publico" | "clientes", string>>;
  readonly authorise: string;
  readonly draft: string;
  readonly publish: string;
  readonly withdraw: string;
  readonly confirmWithdraw: string;
  readonly cancel: string;
  readonly close: string;
  readonly needSource: string;
  readonly needAuthorisation: string;
  readonly invalidFile: string;
  readonly importFailed: string;
  readonly categories: Readonly<Record<string, string>>;
  readonly products: Readonly<Record<string, string>>;
};

type Source = "ficheiro" | "ligacao";

/**
 * WEB-PREMIUM-04.R1 — «Inserir/Gerir vídeo» a partir dos cartões da biblioteca (só consola).
 * Cada operação volta a ser autorizada no servidor (Server Action → DAL staff aal2 → RPC com
 * papel comercial → auditoria). O vídeo fica ligado ao cartão pela capa (`thumbnail_key`).
 */
export function AcademyManager({
  cards,
  libraryLabels,
  labels,
  uploadEnabled,
}: {
  cards: readonly ManagedCard[];
  libraryLabels: AcademyLabels;
  labels: ManagerLabels;
  uploadEnabled: boolean;
}) {
  const [active, setActive] = useState<ManagedCard | null>(null);
  const [notice, setNotice] = useState("");
  return (
    <section aria-labelledby="academia-gestao" className="grid gap-4" data-testid="academia-gestao">
      <div>
        <h2 id="academia-gestao" className="text-xl font-bold">
          {labels.title}
        </h2>
        <p className="text-muted-foreground text-sm">{labels.intro}</p>
      </div>
      <p role="status" aria-live="polite" className="text-sm font-semibold">
        {notice}
      </p>
      <AcademyLibrary
        entries={cards.map((c) => c.entry)}
        labels={libraryLabels}
        headingLevel={3}
        manageAction={(entry) =>
          cards.find((c) => c.entry.key === entry.key)?.record ? labels.manage : labels.insert
        }
        onManage={(entry) => {
          setNotice("");
          setActive(cards.find((c) => c.entry.key === entry.key) ?? null);
        }}
      />
      {active && (
        <VideoEditor
          key={active.entry.key}
          card={active}
          labels={labels}
          uploadEnabled={uploadEnabled}
          onClose={(message) => {
            setActive(null);
            if (message) setNotice(message);
          }}
        />
      )}
    </section>
  );
}

function VideoEditor({
  card,
  labels,
  uploadEnabled,
  onClose,
}: {
  card: ManagedCard;
  labels: ManagerLabels;
  uploadEnabled: boolean;
  onClose: (message?: string) => void;
}) {
  const id = useId();
  const ref = useRef<HTMLDialogElement>(null);
  const { entry, record } = card;
  const [source, setSource] = useState<Source>(record?.sourceKind ?? "ficheiro");
  const [fileUrl, setFileUrl] = useState(record?.sourceKind === "ficheiro" ? record.url : "");
  const [link, setLink] = useState(record?.sourceKind === "ligacao" ? record.url : "");
  const [title, setTitle] = useState(record?.title ?? entry.title);
  const [description, setDescription] = useState(record?.description ?? entry.description);
  const [category, setCategory] = useState<string>(record?.category ?? entry.category);
  const [captions, setCaptions] = useState(record?.captionsUrl ?? "");
  const [visibility, setVisibility] = useState<"publico" | "clientes">(
    record?.visibility ?? "publico",
  );
  const [authorised, setAuthorised] = useState(false);
  const [askWithdraw, setAskWithdraw] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [problem, setProblem] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Readonly<Record<string, string>>>({});
  const [pending, startTransition] = useTransition();
  const canonical = youtubeLink(link);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    // Sem limpeza: ao sair do DOM o diálogo fecha-se; chamar close() aqui (StrictMode) fecharia-o logo.
  }, []);

  async function importFile(file: File | undefined) {
    setProblem("");
    if (!file) return;
    const head = new Uint8Array(await file.slice(0, 64).arrayBuffer());
    const container = sniffVideo(head);
    if (!container || file.size === 0 || file.size > MAX_ACADEMY_VIDEO_BYTES) {
      setProblem(labels.invalidFile);
      return;
    }
    setUploading(true);
    try {
      const response = await fetch("/media/academia/importar", {
        method: "POST",
        body: file,
        headers: { "Content-Type": VIDEO_MIME[container] },
        credentials: "same-origin",
      });
      const body = (await response.json().catch(() => ({}))) as { url?: string; error?: string };
      if (response.ok && body.url) setFileUrl(body.url);
      else
        setProblem(
          response.status === 503
            ? labels.uploadBlocked
            : response.status === 413 || response.status === 415 || response.status === 422
              ? labels.invalidFile
              : labels.importFailed,
        );
    } catch {
      setProblem(labels.importFailed);
    } finally {
      setUploading(false);
    }
  }

  function submit(status: "rascunho" | "publicado" | "arquivado") {
    setProblem("");
    setFieldErrors({});
    const url =
      status === "arquivado" && record ? record.url : source === "ligacao" ? canonical : fileUrl;
    if (!url) {
      setProblem(labels.needSource);
      return;
    }
    if (status === "publicado" && !authorised) {
      setProblem(labels.needAuthorisation);
      return;
    }
    const values: Record<string, string> = {
      title: status === "arquivado" && record ? record.title : title,
      description: status === "arquivado" && record ? (record.description ?? "") : description,
      category: status === "arquivado" && record ? record.category : category,
      product: entry.product ?? "",
      kind: "video",
      source_kind: status === "arquivado" && record ? record.sourceKind : source,
      url,
      thumbnail_key: entry.slotId ?? "",
      duration_seconds: record?.durationSeconds ? String(record.durationSeconds) : "",
      captions_url: status === "arquivado" && record ? (record.captionsUrl ?? "") : captions,
      visibility: status === "arquivado" && record ? record.visibility : visibility,
      status,
      sort: String(card.sort),
    };
    if (record) {
      values.id = record.id;
      values.version = String(record.version);
    }
    const form = new FormData();
    for (const [name, value] of Object.entries(values)) form.set(name, value);
    startTransition(async () => {
      const result: PortalFormState = await saveMediaAction(PORTAL_IDLE, form);
      if (result.status === "success") onClose(result.message);
      else if (result.status === "error") {
        setProblem(result.message);
        setFieldErrors(result.fieldErrors);
      }
    });
  }

  const input = "border-border bg-elevated w-full min-w-0 rounded-lg border px-3 py-2.5";
  const segment = (active: boolean) =>
    `rounded-full px-4 py-2.5 text-sm font-bold ${active ? "bg-primary text-primary-foreground" : "text-foreground"}`;
  const error = (name: string) =>
    fieldErrors[name] ? (
      <span className="text-danger text-xs" id={`${id}-${name}-erro`}>
        {fieldErrors[name]}
      </span>
    ) : null;

  return (
    <dialog
      ref={ref}
      aria-labelledby={`${id}-titulo`}
      onClose={() => onClose()}
      className="kg-modal bg-background text-foreground m-auto w-full max-w-2xl overflow-y-auto rounded-2xl p-0 backdrop:bg-black/70"
      data-testid="academia-editor"
    >
      <form
        className="grid gap-5 p-5 sm:p-8"
        onSubmit={(e) => {
          e.preventDefault();
          submit("rascunho");
        }}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="kg-tag">{entry.tag}</p>
            <h2 id={`${id}-titulo`} className="kg-heading text-subheading mt-2">
              {record ? labels.manage : labels.insert}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => ref.current?.close()}
            aria-label={labels.close}
            className="border-border grid size-11 shrink-0 place-items-center rounded-full border"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" className="kg-ui">
              <path d="m6 6 12 12M6 18 18 6" />
            </svg>
          </button>
        </div>

        <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-3">
          <MediaPicture
            asset={entry.cover}
            sizes="200px"
            className="aspect-video w-full rounded-lg object-cover"
          />
          <div className="grid gap-1 sm:col-span-2">
            <label className="grid gap-1 text-sm font-medium" htmlFor={`${id}-title`}>
              {labels.fieldTitle}
              <input
                id={`${id}-title`}
                required
                minLength={3}
                maxLength={140}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className={input}
              />
              {error("title")}
            </label>
            <small className="text-muted-foreground">{labels.cover}</small>
            {error("thumbnail_key")}
          </div>
        </div>

        <fieldset className="grid gap-3">
          <legend className="mb-2 text-sm font-bold">{labels.source}</legend>
          <div className="border-border bg-elevated grid grid-cols-2 gap-1 rounded-full border p-1">
            <button
              type="button"
              aria-pressed={source === "ficheiro"}
              onClick={() => setSource("ficheiro")}
              className={segment(source === "ficheiro")}
            >
              {labels.file}
            </button>
            <button
              type="button"
              aria-pressed={source === "ligacao"}
              onClick={() => setSource("ligacao")}
              className={segment(source === "ligacao")}
            >
              {labels.youtube}
            </button>
          </div>
          {source === "ficheiro" ? (
            <div className="border-gold/50 bg-secondary/40 grid gap-2 rounded-xl border border-dashed p-4">
              {uploadEnabled ? (
                <>
                  <label className="grid gap-1 text-sm font-medium" htmlFor={`${id}-ficheiro`}>
                    {labels.choose}
                    <input
                      id={`${id}-ficheiro`}
                      type="file"
                      accept="video/mp4,video/webm,.mp4,.webm"
                      disabled={uploading || pending}
                      onChange={(e) => void importFile(e.target.files?.[0])}
                      className="file:bg-primary file:text-primary-foreground text-sm file:mr-3 file:rounded-md file:border-0 file:px-3 file:py-2 file:font-bold"
                    />
                  </label>
                  <small className="text-muted-foreground">{labels.fileHelp}</small>
                </>
              ) : (
                <p className="border-border rounded-lg border p-3 text-sm" role="note">
                  {labels.uploadBlocked}
                </p>
              )}
              {uploading && (
                <p role="status" className="text-sm">
                  {labels.importing}
                </p>
              )}
              {fileUrl && !uploading && (
                <>
                  <video
                    key={fileUrl}
                    controls
                    preload="metadata"
                    playsInline
                    src={fileUrl}
                    aria-label={`${labels.current}: ${title}`}
                    className="bg-inverse max-h-64 w-full rounded-lg"
                    data-testid="academia-previsualizacao"
                  />
                  <small className="text-muted-foreground font-mono break-all">{fileUrl}</small>
                </>
              )}
            </div>
          ) : (
            <div className="grid gap-2">
              <label className="grid gap-1 text-sm font-medium" htmlFor={`${id}-ligacao`}>
                {labels.youtubeLabel}
                <input
                  id={`${id}-ligacao`}
                  type="url"
                  inputMode="url"
                  maxLength={500}
                  value={link}
                  onChange={(e) => setLink(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=…"
                  aria-invalid={link !== "" && !canonical}
                  className={input}
                />
              </label>
              {link && !canonical ? (
                <p className="text-danger text-sm" role="alert">
                  {labels.youtubeInvalid}
                </p>
              ) : canonical ? (
                <a
                  href={canonical}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-gold text-sm font-bold underline"
                >
                  {labels.youtubeCheck} ↗<span className="sr-only"> ({canonical})</span>
                </a>
              ) : (
                <small className="text-muted-foreground">{labels.youtubeHelp}</small>
              )}
            </div>
          )}
        </fieldset>

        <label className="grid gap-1 text-sm font-medium" htmlFor={`${id}-description`}>
          {labels.fieldDescription}
          <textarea
            id={`${id}-description`}
            rows={2}
            maxLength={600}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className={input}
          />
          {error("description")}
        </label>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="grid gap-1 text-sm font-medium" htmlFor={`${id}-category`}>
            {labels.fieldCategory}
            <select
              id={`${id}-category`}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className={input}
            >
              {Object.entries(labels.categories).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <p className="grid gap-1 text-sm font-medium">
            {labels.fieldProduct}
            <span className="border-border rounded-lg border px-3 py-2.5 font-normal">
              {entry.product ? (labels.products[entry.product] ?? entry.product) : "—"}
            </span>
          </p>
          <label className="grid gap-1 text-sm font-medium" htmlFor={`${id}-visibility`}>
            {labels.visibility}
            <select
              id={`${id}-visibility`}
              value={visibility}
              onChange={(e) =>
                setVisibility(e.target.value === "clientes" ? "clientes" : "publico")
              }
              className={input}
            >
              <option value="publico">{labels.visibilityOptions.publico}</option>
              <option value="clientes">{labels.visibilityOptions.clientes}</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm font-medium" htmlFor={`${id}-captions`}>
            {labels.fieldCaptions}
            <input
              id={`${id}-captions`}
              maxLength={300}
              value={captions}
              onChange={(e) => setCaptions(e.target.value)}
              placeholder="/media/academia/legendas.pt.vtt"
              className={input}
            />
            {error("captions_url")}
          </label>
        </div>
        {error("url")}

        <label className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            checked={authorised}
            onChange={(e) => setAuthorised(e.target.checked)}
            className="mt-1 size-4"
          />
          {labels.authorise}
        </label>

        {problem && (
          <p className="text-danger text-sm font-semibold" role="alert">
            {problem}
          </p>
        )}

        <div className="flex flex-wrap gap-3">
          <button
            type="submit"
            disabled={pending || uploading}
            className="border-border rounded-btn min-h-12 border px-5 text-sm font-bold"
          >
            {labels.draft}
          </button>
          <button
            type="button"
            disabled={pending || uploading}
            onClick={() => submit("publicado")}
            className="bg-accent text-accent-foreground kg-gold rounded-btn min-h-12 px-5 text-sm font-bold"
          >
            {labels.publish}
          </button>
          {record && record.status !== "arquivado" && (
            <button
              type="button"
              disabled={pending}
              onClick={() => (askWithdraw ? submit("arquivado") : setAskWithdraw(true))}
              className="border-danger text-danger rounded-btn min-h-12 border px-5 text-sm font-bold"
            >
              {askWithdraw ? labels.confirmWithdraw : labels.withdraw}
            </button>
          )}
          <button
            type="button"
            onClick={() => ref.current?.close()}
            className="rounded-btn min-h-12 px-5 text-sm font-bold underline"
          >
            {labels.cancel}
          </button>
        </div>
      </form>
    </dialog>
  );
}
