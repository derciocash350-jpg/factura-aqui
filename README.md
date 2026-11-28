# Factura Aqui

Factura em segundos. Cobra no WhatsApp.

Aplicação de facturação para negócios angolanos: Kwanzas, IVA, dólares com câmbio, e partilha de facturas por WhatsApp com uma página pública que o cliente abre sem instalar nada.

## O que a distingue

- **Venda rápida.** Toque nos produtos, escolha como o cliente paga (Numerário, Multicaixa Express, TPA, Transferência) e emita uma factura-recibo.
- **Envio por WhatsApp.** Cada documento tem um link público (`/f/<token>`) com os dados de pagamento, botão para copiar o IBAN e PDF.
- **Quem lhe deve.** O painel começa pelo dinheiro por receber, com as facturas em atraso e um botão "Cobrar" que abre o WhatsApp com a mensagem pronta.
- **Kz e US$.** Factura em dólares com câmbio guardado no documento e equivalente em Kz.
- **Pensada para o telemóvel.** Barra inferior com botão central de venda, modo escuro e instalável como app.

## Stack

Next.js 15 (App Router) · React 19 · Supabase (Auth, Postgres, RLS) · jsPDF · Vercel

## Desenvolvimento local

```bash
npm install
cp .env.example .env.local   # preencher a chave publishable do Supabase
npm run dev
```

Variáveis de ambiente:

| Nome | Valor |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | URL do projecto Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | chave publishable (`sb_publishable_...`) |

A chave publishable é pública por desenho. A segurança vem das políticas RLS da base de dados. Nunca coloque a `service_role` neste projecto.

## Base de dados (Supabase)

Projecto: `factura-aqui` (região `eu-west-1`). Tabelas: `companies`, `clients`, `products`, `invoices`, `invoice_lines`, todas com RLS por `owner_id`.

- `issue_invoice(p jsonb)` emite o documento: calcula totais no servidor, numera de forma atómica (`FT 2026/0001`) e valida isenção de IVA e câmbio.
- `get_public_invoice(p_token text)` alimenta a página pública, sem expor dados do cliente além do nome e NIF.
- O trigger `invoices_guard` torna imutáveis as facturas emitidas e impede reabrir as anuladas.

Para versionar o esquema neste repositório: `supabase link --project-ref xeabcisrwoaljxhseirw && supabase db pull`.

## Deploy na Vercel

1. Em vercel.com, **Add New > Project** e importe este repositório do GitHub.
2. Em **Environment Variables**, defina as duas variáveis acima (Production, Preview e Development).
3. **Deploy**.
4. No Supabase, em **Authentication > URL Configuration**, defina o *Site URL* com o domínio da Vercel e acrescente `https://<dominio>/**` aos *Redirect URLs*. Sem isto, o email de confirmação de conta aponta para o endereço errado.

## Aviso fiscal

Em Angola, o software de facturação precisa de certificação da AGT para emitir documentos com validade fiscal. O Factura Aqui é uma ferramenta de gestão e os seus documentos não substituem facturas certificadas. O rodapé dos PDFs diz isso por defeito e pode ser editado em Definições.
