import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { CORE_TRADES } from '@/lib/core-trades';

/**
 * The "Industries" dropdown on the marketing pages: the four trades we lead
 * with, then one quiet link to every other trade on /industries.
 */
export default function TradesMenu() {
  const t = useTranslations('home');

  return (
    <div className="absolute top-full left-0 mt-2 w-60 bg-[#12151C] rounded-lg shadow-xl border border-white/10 py-2 z-50">
      <div className="px-4 pt-1 pb-1.5 text-[11px] font-semibold uppercase tracking-wide text-white/40">
        {t('tradesBadge')}
      </div>
      {CORE_TRADES.map((trade) => (
        <Link
          key={trade.slug}
          href={`/industries/${trade.slug}`}
          className="block px-4 py-2 text-base text-white/90 hover:bg-white/5 no-underline"
        >
          {trade.icon} {t(trade.labelKey)}
        </Link>
      ))}
      <div className="border-t border-white/10 mt-2 pt-2">
        <Link href="/industries" className="block px-4 py-2 text-sm text-white/50 hover:text-white hover:bg-white/5 no-underline">
          {t('viewAllIndustries')} →
        </Link>
      </div>
    </div>
  );
}
