/**
 * The public pages once carried invented customer quotes and result numbers
 * ("Join thousands", "3x faster"). Add one back only with a real customer or
 * a measured figure behind it, and update this test when you do.
 */
import fs from 'fs';
import path from 'path';

const root = path.resolve(__dirname, '../../..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

const files = ['en', 'es'].flatMap((lang) =>
  ['blog', 'demo', 'marketing'].map((name) => `messages/${lang}/${name}.json`)
).concat('src/app/industries/[slug]/page.tsx', 'src/app/jenny/page.tsx', 'src/lib/competitor-data.ts');

describe('public pages make no claims we cannot back up', () => {
  it.each(files)('%s', (file) => {
    const claims = read(file).match(
      /join (hundreds|thousands)|únete a (cientos|miles)|\d+x faster|\d+ veces más rápido|average of \$|promedio de \$|Intuit-certified|testimonial|win-back|automatic (review )?responses|respuestas automáticas/gi
    );
    expect(claims).toBeNull();
  });
});
