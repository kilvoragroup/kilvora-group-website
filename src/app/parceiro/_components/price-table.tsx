import { partner } from "@/content/partner";
import { sdProductLabels } from "@/content/support";
import type { PriceEntry } from "@/services/portal/partner";

import { t } from "../../cliente/_lib/text";
import { card, label, money, when } from "./partner-parts";

/** Preçário oficial em vigor (só leitura), partilhado pelo parceiro e pela consola comercial. */
export function PriceTable({ prices }: { prices: readonly PriceEntry[] }) {
  const c = partner.common;
  const p = partner.prices;
  return (
    <section aria-labelledby="pt-precario" className={card}>
      <h2 id="pt-precario" className="sr-only">
        {t(partner.prices.title)}
      </h2>
      <p className="text-muted-foreground text-sm">{t(c.officialPrices)}</p>
      {prices.length === 0 ? (
        <p className="text-muted-foreground text-sm">{t(p.empty)}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm" data-testid="pt-precario-lista">
            <thead className="text-muted-foreground">
              <tr>
                <th scope="col" className="py-2 pr-4 font-medium">
                  {t(c.service)}
                </th>
                <th scope="col" className="py-2 pr-4 font-medium">
                  {t(c.product)}
                </th>
                <th scope="col" className="py-2 pr-4 font-medium">
                  {t(p.unit)}
                </th>
                <th scope="col" className="py-2 pr-4 font-medium">
                  {t(c.unitPrice)}
                </th>
                <th scope="col" className="py-2 pr-4 font-medium">
                  {t(c.version)}
                </th>
                <th scope="col" className="py-2 font-medium">
                  {t(p.published)}
                </th>
              </tr>
            </thead>
            <tbody className="divide-border divide-y">
              {prices.map((price) => (
                <tr key={price.priceId}>
                  <td className="py-2 pr-4">
                    {price.serviceName}
                    <span className="text-muted-foreground block font-mono text-xs">
                      {price.serviceCode}
                    </span>
                  </td>
                  <td className="py-2 pr-4">{label(sdProductLabels, price.product)}</td>
                  <td className="py-2 pr-4">{price.unit}</td>
                  <td className="py-2 pr-4 font-semibold">
                    {money(price.unitPrice, price.currency)}
                  </td>
                  <td className="py-2 pr-4">v{price.version}</td>
                  <td className="text-muted-foreground py-2">{when(price.publishedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
