import "server-only";

import { site } from "@/config/site";
import { academy } from "@/content/academy";
import { resolve, type Text } from "@/content/types";
import { mediaCategoryLabels, productLabels, webPremium } from "@/content/web-premium";
import { MEDIA_CATEGORIES } from "@/domain/web/premium";

import type { ManagerLabels } from "./academy-manager";

/** Textos resolvidos (servidor) do gestor de vídeos da Academia (WEB-PREMIUM-04.R1). */
const r = (value: Text) => resolve(value, site.locale) as string;

export function managerLabels(): ManagerLabels {
  const m = academy.manager;
  const f = webPremium.admin.fields;
  const o = webPremium.admin.options;
  return {
    title: r(m.title),
    intro: r(m.intro),
    insert: r(m.insert),
    manage: r(m.manage),
    source: r(m.source),
    file: r(m.file),
    youtube: m.youtube,
    choose: r(m.choose),
    fileHelp: r(m.fileHelp),
    importing: r(m.importing),
    imported: r(m.imported),
    uploadBlocked: r(m.uploadBlocked),
    youtubeLabel: r(m.youtubeLabel),
    youtubeHelp: r(m.youtubeHelp),
    youtubeCheck: r(m.youtubeCheck),
    youtubeInvalid: r(m.youtubeInvalid),
    current: r(m.current),
    cover: r(m.cover),
    fieldTitle: r(f.title),
    fieldDescription: r(f.description),
    fieldCategory: f.category,
    fieldProduct: "Produto",
    fieldCaptions: f.captions,
    visibility: m.visibility,
    visibilityOptions: { publico: r(o.publico), clientes: r(o.clientes) },
    authorise: r(m.authorise),
    draft: r(m.draft),
    publish: m.publish,
    withdraw: r(m.withdraw),
    confirmWithdraw: r(m.confirmWithdraw),
    cancel: m.cancel,
    close: m.close,
    needSource: r(m.needSource),
    needAuthorisation: r(m.needAuthorisation),
    invalidFile: r(m.invalidFile),
    importFailed: r(m.importFailed),
    categories: Object.fromEntries(MEDIA_CATEGORIES.map((c) => [c, r(mediaCategoryLabels[c])])),
    products: { ...productLabels },
  };
}
