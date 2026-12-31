import { Info } from 'lucide-react';
import { complianceDisclaimer } from '@/lib/compliance-disclaimer';

interface ComplianceDisclaimerProps {
  /** 'es' for Spanish; anything else shows English. */
  language?: string | null;
  className?: string;
}

/**
 * One quiet line at the foot of a compliance screen. Informational, not a
 * warning: the screens above it are the product, and this says how to use them.
 */
export default function ComplianceDisclaimer({ language, className = '' }: ComplianceDisclaimerProps) {
  return (
    <p
      className={`flex items-start gap-2 text-xs text-gray-500 border-t border-gray-100 pt-4 mt-8 ${className}`}
      data-testid="compliance-disclaimer"
    >
      <Info className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" aria-hidden="true" />
      <span>{complianceDisclaimer(language)}</span>
    </p>
  );
}
