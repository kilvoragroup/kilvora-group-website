# WC-COMERCIAL — WC-HCM, WC-PORTFOLIO e WC-PARTNER

Estado: implementado localmente na branch `feat/wc-comercial` (sem commit). DP-WC-21…30 aprovadas; **textos originais por fornecer** (não inventados).

## 1. Fontes (Docs/, só leitura)

- Proposta comercial Kilvora HCM v3.1 (`Kilvora_HCM_v31.pptx`, 30 diapositivos): escalões, preços AO/BR, recursos, serviços, suporte, SLA, exemplos de proposta.
- Apresentação comercial (`Kilvora_HCM_Apresentacao_Comercial.pdf`, 5 pp.): benefícios, domínios, perfis — publicada como catálogo PDF (`public/catalogos/`), sem preços nem contactos.
- Texto comercial (`Texto comercial_Kilvora HCM .docx`): hero, chamadas e aviso de homologação.
- **Capturas reais do HCM: não existem em `Docs/`.** A galeria fica vazia (aviso) até haver capturas do ambiente homologado com dados fictícios.

## 2. Arquitectura

| Peça                        | Ficheiro                                               | Regra                                                                                                                                      |
| --------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Catálogo central versionado | `src/content/catalog/hcm.ts` (v3.1)                    | Única fonte de preços; nova tabela = nova versão; AO em Kz inteiros, BR em centavos                                                        |
| Motor do simulador          | `src/domain/hcm-pricing.ts`                            | Puro; −10% só na subscrição base; reproduz os exemplos oficiais (1.153.000 Kz / R$ 10.174,20)                                              |
| Publicação dos preços       | `src/config/commercial.ts`                             | Oculto em Production salvo `KILVORA_HCM_PRICING_PUBLIC=true` (só servidor); oculto ⇒ nenhum valor no HTML nem no bundle                    |
| Página HCM                  | `src/app/produtos/kilvora-hcm/`                        | 6 benefícios, 12 cartões com filtro e detalhe, perfis, galeria, 9 escalões AO/BR + Corporate, simulador, serviços, formação, suporte e SLA |
| Galeria                     | `src/content/hcm-gallery.ts`                           | Rejeita capturas `empty`/`loading`/`error`, fora de `public/produtos/kilvora-hcm/` ou sem texto alternativo                                |
| Programa de parceiros       | `src/app/parceiros/`, `src/content/partner-program.ts` | Benefícios, adesão, acesso ao portal; **sem percentagens, margens nem valores**                                                            |
| Portfólio                   | `src/app/portfolio/`, `src/content/portfolio.ts`       | Só projectos com `authorization: "concedida"` e referência registada                                                                       |

- Pedido de proposta e de demonstração: `mailto:` para o email aprovado, com o resumo da simulação; sem confirmação fictícia.
- O WhatsApp que aparece na proposta v3.1 **não** é publicado (contacto não aprovado em `config/contacts.ts`).
- O catálogo público não contém regras de remuneração de parceiros; a regra comercial reservada continua só no Control Center (M8), nunca no código.
- Os preços e regras sintéticos da homologação (G3.H, KG-B05.H) vivem só na base de homologação; o website não lê preços da base.

## 3. Portfólio YONNE REIS

- Capturas desktop (1440×900) e móvel (390×844) de `https://yonne-reis.com.br/`, validadas (sem carregamento nem erros) e optimizadas em WebP, guardadas em `assets-pendentes/portfolio/yonne-reis/` (**ignorado pelo Git, não servido**).
- Descrição factual a partir do próprio website; os contadores do website do cliente são animados e não foram usados; sem métricas nem testemunhos.
- Para publicar: registar a autorização (data e forma) em `authorizationRef`, mudar para `concedida`, mover as imagens para `public/portfolio/yonne-reis/` e preencher `images`; acrescentar `/portfolio` à navegação.

## 4. Validação

- Vitest 899/899 (17 novos: motor, catálogo, publicação, galeria, portfólio, confidencialidade); portão global `verify` PASS.
- Verificação funcional no build local (21/21): 6 + 12 cartões, filtro e detalhe acessíveis, 18 linhas de preçário, Corporate, simulador AO/BR igual aos exemplos oficiais, `mailto` com resumo, Corporate acima de 1.000, PDF 200, parceiros sem termos reservados, portfólio sem a marca, imagens pendentes 404, 390 px sem deslocamento horizontal, sem erros de consola.
- Bundle do navegador: 0 ocorrências de `rate_pct`, `pb_rule`, `pb_my_commission_terms`.
