import { Fragment, type ReactNode } from 'react';
import { helpHref, isPublicHelpSlug } from '@/lib/help-links';

/**
 * Renders the Markdown our wiki/*.md articles use: headings, lists, tables,
 * quotes, code, rules, bold, italics, inline code and links. It builds React
 * elements and never injects HTML.
 */

/** GitHub-style anchor, so existing "Article#section" links keep working. */
export function headingId(text: string): string {
  return text
    .replace(/[*`]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .replace(/\s/g, '-');
}

function link(label: string, target: string, key: number): ReactNode {
  const cls = 'text-[#0b7fd6] underline underline-offset-2 hover:text-[#0A0C11]';
  if (/^(https?:|mailto:|tel:)/i.test(target)) {
    const external = /^https?:/i.test(target);
    return (
      <a key={key} href={target} className={cls} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
        {inline(label)}
      </a>
    );
  }
  if (target.startsWith('#')) return <a key={key} href={target} className={cls}>{inline(label)}</a>;
  const [slug, anchor] = target.split('#');
  if (!isPublicHelpSlug(slug)) return <Fragment key={key}>{inline(label)}</Fragment>;
  return <a key={key} href={helpHref(slug, anchor)} className={cls}>{inline(label)}</a>;
}

const INLINE = /(`[^`]+`)|\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)|(?<![\w*])\*([^*\s][^*]*?)\*(?![\w*])|(?<![\w_])_([^_\s][^_]*?)_(?![\w_])/;

export function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let rest = text;
  let key = 0;
  for (let m = INLINE.exec(rest); m; m = INLINE.exec(rest)) {
    if (m.index > 0) out.push(rest.slice(0, m.index));
    if (m[1]) out.push(<code key={key++} className="rounded bg-gray-100 px-1.5 py-0.5 text-[0.9em]">{m[1].slice(1, -1)}</code>);
    else if (m[2]) out.push(<strong key={key++}>{inline(m[2])}</strong>);
    else if (m[3]) out.push(link(m[3], m[4], key++));
    else out.push(<em key={key++}>{inline(m[5] || m[6])}</em>);
    rest = rest.slice(m.index + m[0].length);
  }
  if (rest) out.push(rest);
  return out;
}

const LIST_ITEM = /^(\s*)([-*]|\d+\.)\s+(.*)$/;
const cells = (row: string) =>
  row.trim().replace(/^\|/, '').replace(/\|$/, '').split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));
/** A guide row whose link points at an article we do not show. */
const pointsToHiddenArticle = (row: string) => {
  const m = row.match(/^\|\s*\[[^\]]+\]\(([^)#\s]+)[^)]*\)/);
  return !!m && !/^\w+:/.test(m[1]) && !isPublicHelpSlug(m[1]);
};

function list(lines: string[], key: number): ReactNode {
  const base = lines[0].match(LIST_ITEM)![1].length;
  const ordered = /\d/.test(lines[0].match(LIST_ITEM)![2]);
  const items: { text: string; children: string[] }[] = [];
  for (const line of lines) {
    const m = line.match(LIST_ITEM);
    if (m && m[1].length <= base) items.push({ text: m[3], children: [] });
    else if (m || items[items.length - 1].children.length) items[items.length - 1].children.push(line);
    else items[items.length - 1].text += ` ${line.trim()}`;
  }
  const Tag = ordered ? 'ol' : 'ul';
  const start = ordered ? parseInt(lines[0].trim(), 10) : undefined;
  return (
    <Tag key={key} {...(ordered && start !== 1 ? { start } : {})} className={`${ordered ? 'list-decimal' : 'list-disc'} my-3 space-y-1.5 pl-6`}>
      {items.map((it, i) => (
        <li key={i}>{inline(it.text)}{it.children.length ? blocks(it.children) : null}</li>
      ))}
    </Tag>
  );
}

const HEADING_CLASS: Record<number, string> = {
  2: 'mt-10 mb-3 text-2xl font-bold',
  3: 'mt-7 mb-2 text-lg font-bold',
  4: 'mt-5 mb-2 font-bold',
};

function blocks(lines: string[]): ReactNode[] {
  const out: ReactNode[] = [];
  let i = 0;
  const take = (test: (l: string) => boolean) => {
    const from = i;
    while (i < lines.length && test(lines[i])) i++;
    return lines.slice(from, i);
  };
  while (i < lines.length) {
    const line = lines[i];
    const key = i;
    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    if (!line.trim()) { i++; continue; }
    if (/^\s*```/.test(line)) {
      i++;
      const code = take((l) => !/^\s*```/.test(l));
      i++;
      out.push(<pre key={key} className="my-4 overflow-x-auto rounded-lg bg-gray-900 p-4 text-sm text-gray-100"><code>{code.join('\n')}</code></pre>);
    } else if (heading) {
      i++;
      const level = Math.min(Math.max(heading[1].length, 2), 4);
      const Tag = `h${level}` as 'h2' | 'h3' | 'h4';
      out.push(<Tag key={key} id={headingId(heading[2])} className={`${HEADING_CLASS[level]} scroll-mt-6`}>{inline(heading[2])}</Tag>);
    } else if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) {
      i++; // sections already have space above their heading
    } else if (line.trim().startsWith('|')) {
      const rows = take((l) => l.trim().startsWith('|'));
      const body = rows.slice(2).filter((r) => !pointsToHiddenArticle(r.trim()));
      out.push(
        <div key={key} className="my-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead><tr>{cells(rows[0]).map((c, n) => <th key={n} className="border-b-2 border-gray-200 py-2 pr-4 font-semibold">{inline(c)}</th>)}</tr></thead>
            <tbody>{body.map((r, n) => <tr key={n}>{cells(r).map((c, k) => <td key={k} className="border-b border-gray-100 py-2 pr-4 align-top">{inline(c)}</td>)}</tr>)}</tbody>
          </table>
        </div>
      );
    } else if (/^\s*>/.test(line)) {
      const quote = take((l) => /^\s*>/.test(l)).map((l) => l.replace(/^\s*>\s?/, ''));
      out.push(<blockquote key={key} className="my-4 border-l-4 border-[#1FE3C4] bg-gray-50 px-4 py-2">{blocks(quote)}</blockquote>);
    } else if (LIST_ITEM.test(line)) {
      out.push(list(take((l) => LIST_ITEM.test(l) || (/^\s{2,}\S/.test(l) && !/^\s*```/.test(l))), key));
    } else {
      const start = i++;
      while (i < lines.length && lines[i].trim() && !/^\s*(#{1,6}\s|```|\||>)/.test(lines[i]) && !LIST_ITEM.test(lines[i]) && !/^\s*-{3,}\s*$/.test(lines[i])) i++;
      out.push(<p key={key} className="my-3">{inline(lines.slice(start, i).join(' '))}</p>);
    }
  }
  return out;
}

export default function HelpMarkdown({ content }: { content: string }) {
  // The page header already shows the article title (the first "# " line).
  return <>{blocks(content.replace(/^\s*#\s+.*\n?/, '').split('\n'))}</>;
}
