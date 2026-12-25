import React from 'react';
import fs from 'fs';
import path from 'path';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import HelpMarkdown, { headingId } from '@/components/help/HelpMarkdown';
import { helpHref, isPublicHelpSlug } from '@/lib/help-links';

const ROOT = path.resolve(__dirname, '../../..');
const wiki = fs.readdirSync(path.join(ROOT, 'wiki')).filter((f) => f.endsWith('.md'));
const slugs = wiki.map((f) => f.replace(/\.md$/, '')).filter(isPublicHelpSlug);
const read = (slug) => fs.readFileSync(path.join(ROOT, 'wiki', `${slug}.md`), 'utf8');

it('points every Help menu entry at an article that exists', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/components/help/HelpButton.tsx'), 'utf8');
  const used = [...src.matchAll(/helpHref\('([^']+)'\)/g)].map((m) => m[1]);
  expect(used.length).toBeGreaterThan(15);
  used.forEach((slug) => expect(slugs).toContain(slug));
});

it('never sends a contractor to GitHub from the Help menu or Ask Jenny', () => {
  for (const f of ['HelpButton.tsx', 'AskJennyDrawer.tsx']) {
    expect(fs.readFileSync(path.join(ROOT, 'src/components/help', f), 'utf8')).not.toMatch(/github\.com/i);
  }
});

it.each(slugs)('%s renders with working links and no leftover Markdown', (slug) => {
  const { container } = render(<HelpMarkdown content={read(slug)} />);
  expect(container.querySelectorAll('h2').length).toBeGreaterThan(0);
  container.querySelectorAll('code').forEach((c) => c.remove());
  expect(container.textContent).not.toMatch(/\*\*|\]\(|^#+ |```/m);
  container.querySelectorAll('a').forEach((a) => {
    const href = a.getAttribute('href');
    expect(href).not.toMatch(/github\.com/i);
    if (!href.startsWith('/help/') && !href.startsWith('#')) return;
    const [target, anchor] = href.replace(/^\/help\//, '').split('#');
    const to = href.startsWith('#') ? slug : target.replace(/\/$/, '') || 'Home';
    expect(slugs).toContain(to);
    if (anchor) expect([...read(to).matchAll(/^#+\s+(.*)$/gm)].map((m) => headingId(m[1]))).toContain(anchor);
  });
});

it('hides developer pages from the home list', () => {
  render(<HelpMarkdown content={read('Home')} />);
  expect(screen.queryByText('API Reference')).toBeNull();
  expect(screen.queryByText(/Developer Reference/)).toBeNull();
  expect(screen.getByRole('link', { name: 'Getting Started' })).toHaveAttribute('href', '/help/Getting-Started/');
  expect(isPublicHelpSlug('API-Reference')).toBe(false);
  expect(helpHref('FAQ', 'billing')).toBe('/help/FAQ/#billing');
});

it('keeps nested lists and shows HTML as text', () => {
  const { container } = render(<HelpMarkdown content={'# T\n1. One\n   - Inner **bold**\n2. Two <img src=x>\n'} />);
  expect(container.querySelector('ol > li ul strong')).toHaveTextContent('bold');
  expect(container.querySelectorAll('ol > li')).toHaveLength(2);
  expect(container.querySelector('img')).toBeNull();
});
