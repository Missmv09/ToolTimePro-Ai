import ComparisonPage from '@/components/ComparisonPage';
import { getCompetitor } from '@/lib/competitor-data';

export const metadata = {
  title: 'Task Iguana vs FieldPulse — Compare Features & Pricing (2026)',
  description: 'More automation, more compliance tools, more trade support at a comparable price. See why contractors choose Task Iguana over FieldPulse.',
};

export default function FieldPulseComparison() {
  const data = getCompetitor('fieldpulse')!;
  return <ComparisonPage data={data} />;
}
