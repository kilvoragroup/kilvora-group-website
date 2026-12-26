import { media } from "@/config/media";
import { getContent } from "@/content";

import { ProductPage, productMetadata } from "../_components/product-page";

export const metadata = productMetadata("kilvora-pos");

/**
 * Kilvora POS (em desenvolvimento): quatro vistas ilustrativas com dados fictícios (referência
 * Premium Transversal), sem funcionalidades publicadas nem disponibilidade comercial.
 */
export default function Page() {
  const { common } = getContent();
  return (
    <ProductPage
      slug="kilvora-pos"
      accent="POS"
      tag={`Produto em desenvolvimento · ${common.inValidation}`}
      intro="Uma solução de ponto de venda e gestão comercial para o comércio e a restauração."
      showcaseIntro="Explore as propostas de interface para o balcão de vendas e a gestão da loja. As funcionalidades e a disponibilidade comercial ainda estão em validação."
      views={[
        {
          asset: media.posVisaoGeral,
          title: "Visão geral",
          strip: "Vendas e stock",
          text: "O painel reúne vendas, categorias, alertas e movimentos de stock.",
        },
        {
          asset: media.posPontoDeVenda,
          title: "Ponto de venda",
          strip: "Balcão e restauração",
          text: "Exemplo de escolha de produtos e de revisão de uma venda num restaurante.",
        },
        {
          asset: media.posDashboard,
          title: "Módulos",
          strip: "Atalhos de gestão",
          text: "O painel de gestão organiza atalhos para as operações da loja.",
        },
        {
          asset: media.posSectores,
          title: "Sectores",
          strip: "Exemplos de utilização",
          text: "Exemplos de aplicação do POS no comércio, na restauração e nos serviços.",
        },
      ]}
      highlightsTitle="Da loja ao balcão"
      highlights={[
        {
          icon: "chart",
          title: "Gestão da loja",
          text: "Consulte o exemplo de painel com vendas do dia, desempenho por categoria e alertas de stock.",
        },
        {
          icon: "sales",
          title: "Balcão de vendas",
          text: "Veja como seleccionar produtos e conferir o valor da venda antes de concluir o pagamento.",
        },
        {
          icon: "store",
          title: "Comércio e restauração",
          text: "Compare os exemplos de utilização numa loja, num restaurante ou num serviço de atendimento.",
        },
      ]}
    />
  );
}
