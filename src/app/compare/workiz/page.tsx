import ComparisonPage from '@/components/ComparisonPage';
import { getCompetitor } from '@/lib/competitor-data';

export const metadata = {
  title: 'Task Iguana vs Workiz — Compare Features & Pricing (2026)',
  description: 'Workiz charges $198/mo to start and extra for automation. Task Iguana starts at $49/mo with Jenny included. See the full comparison.',
};

export default function WorkizComparison() {
  const data = getCompetitor('workiz')!;
  return <ComparisonPage data={data} />;
}
