import ComparisonPage from '@/components/ComparisonPage';
import { getCompetitor } from '@/lib/competitor-data';

export const metadata = {
  title: 'Task Iguana vs Jobber — Compare Features & Pricing (2026)',
  description: 'See why contractors switch from Jobber to Task Iguana. Same scheduling and quoting, plus automation, compliance tools, and built-in translation at a lower price.',
};

export default function JobberComparison() {
  const data = getCompetitor('jobber')!;
  return <ComparisonPage data={data} />;
}
