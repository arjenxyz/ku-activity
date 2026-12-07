import Link from 'next/link';
import type { ReactNode } from 'react';
import { HomeFooter } from '@/components/home/HomeFooter';
import { HomeHeader } from '@/components/home/HomeHeader';
import { APP_DISCLAIMER } from '@/lib/brand';
import { LEGAL_LINKS, type LegalBlock, type ResolvedLegalDoc } from '@/lib/legal';
import { parseInline, type InlineNode } from '@/lib/legal/inline';

function renderNodes(nodes: InlineNode[], keyPrefix = ''): ReactNode[] {
  return nodes.map((node, index) => {
    const key = `${keyPrefix}${index}`;
    switch (node.k) {
      case 'text':
        return node.v;
      case 'code':
        return (
          <code key={key} className="rounded bg-grape-50 px-1 py-0.5 font-mono text-[0.85em] text-ink">
            {node.v}
          </code>
        );
      case 'bold':
        return (
          <strong key={key} className="font-semibold text-ink">
            {renderNodes(node.children, `${key}-`)}
          </strong>
        );
      case 'placeholder':
        return (
          <mark key={key} className="rounded bg-sun-100 px-1 text-ink" title="Doldurulacak bilgi">
            {node.v}
          </mark>
        );
    }
  });
}

function Inline({ text }: { text: string }) {
  return <>{renderNodes(parseInline(text))}</>;
}

function Block({ block }: { block: LegalBlock }) {
  switch (block.t) {
    case 'p':
      return (
        <p className="leading-relaxed">
          <Inline text={block.text} />
        </p>
      );
    case 'ul':
      return (
        <ul className="list-disc space-y-1.5 pl-5 leading-relaxed">
          {block.items.map((item, i) => (
            <li key={i}>
              <Inline text={item} />
            </li>
          ))}
        </ul>
      );
    case 'quote':
      return (
        <blockquote className="space-y-2 border-l-4 border-grape-200 pl-4">
          {block.items.map((item, i) => (
            <p key={i}>
              <Inline text={item} />
            </p>
          ))}
        </blockquote>
      );
    case 'table':
      return (
        <div className="-mx-1 overflow-x-auto">
          <table className="w-full min-w-[32rem] border-collapse text-left text-sm">
            <thead>
              <tr>
                {block.head.map((cell, i) => (
                  <th key={i} scope="col" className="border-b-2 border-grape-100 px-2 py-2 font-semibold text-ink">
                    <Inline text={cell} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, r) => (
                <tr key={r} className="align-top">
                  {row.map((cell, c) => (
                    <td key={c} className="border-b border-grape-50 px-2 py-2">
                      <Inline text={cell} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
  }
}

export function LegalDocument({ doc }: { doc: ResolvedLegalDoc }) {
  return (
    <div className="bz-canvas flex min-h-[100dvh] flex-col text-ink">
      <HomeHeader />
      <main className="flex-1 px-4 pb-8 pt-[calc(var(--home-chrome-h,4.5rem)+1.5rem)] sm:pb-12">
        <article className="mx-auto max-w-3xl rounded-[2rem] bg-white/85 p-6 shadow-soft sm:p-10">
          <nav aria-label="Yasal metinler" className="mb-6 flex flex-wrap gap-2 text-sm">
            {LEGAL_LINKS.map((link) => (
              <Link
                key={link.key}
                href={link.path}
                aria-current={link.key === doc.slug ? 'page' : undefined}
                className={
                  link.key === doc.slug
                    ? 'rounded-full bg-grape-600 px-3 py-1 font-semibold text-white'
                    : 'rounded-full bg-grape-50 px-3 py-1 font-medium text-ink-soft hover:bg-grape-100'
                }
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <h1 className="bz-heading text-2xl sm:text-3xl">{doc.title}</h1>
          <p className="mt-2 text-sm text-ink-muted">
            Sürüm {doc.version} · Yürürlük: <Inline text={doc.effective} />
          </p>

          {doc.openPlaceholders > 0 ? (
            <p role="note" className="mt-4 rounded-2xl bg-sun-100 px-4 py-3 text-sm text-ink">
              <strong className="font-semibold">Taslak:</strong> Bu metin henüz kesinleşmedi. Vurgulu{' '}
              <mark className="rounded bg-sun-300 px-1">[köşeli parantez]</mark> içindeki bilgiler tamamlanacak.
            </p>
          ) : null}

          <div className="mt-6 space-y-4 text-[0.95rem] text-ink-soft">
            {doc.intro.map((block, i) => (
              <Block key={i} block={block} />
            ))}
          </div>

          {doc.sections.map((section, i) => (
            <section key={i} className="mt-8" aria-labelledby={`bolum-${i + 1}`}>
              <h2 id={`bolum-${i + 1}`} className="font-display text-lg font-bold text-ink">
                {i + 1}. <Inline text={section.title} />
              </h2>
              <div className="mt-3 space-y-3 text-[0.95rem] text-ink-soft">
                {section.blocks.map((block, j) => (
                  <Block key={j} block={block} />
                ))}
              </div>
            </section>
          ))}

          <p className="mt-10 rounded-2xl bg-grape-50 px-4 py-3 text-sm text-ink-soft">{APP_DISCLAIMER}</p>
        </article>
      </main>
      <HomeFooter />
    </div>
  );
}
