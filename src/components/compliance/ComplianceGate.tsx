'use client';

import { ReactNode } from 'react';
import ComplianceDisclaimer from '@/components/compliance/ComplianceDisclaimer';
import ComplianceTermsPrompt from '@/components/compliance/ComplianceTermsPrompt';
import Link from 'next/link';
import { Lock } from 'lucide-react';
import {
  complianceAreaForPath,
  complianceAccessDenial,
  type EntitlementCompany,
} from '@/lib/compliance-access';

interface ComplianceGateProps {
  pathname: string | null;
  company: EntitlementCompany | null | undefined;
  role: string | undefined;
  isLoading: boolean;
  children: ReactNode;
}

/**
 * Blocks /dashboard/compliance, /hr-toolkit, /shield and /workforce for
 * companies without the feature, and for roles other than owner/admin.
 * Every other dashboard path passes straight through.
 */
export default function ComplianceGate({ pathname, company, role, isLoading, children }: ComplianceGateProps) {
  const area = complianceAreaForPath(pathname);
  if (!area) return <>{children}</>;

  // Nothing to decide on yet; render nothing rather than flash gated data.
  if (isLoading || !company || !role) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
      </div>
    );
  }

  const denial = complianceAccessDenial(area, company, role);
  if (!denial) {
    return (
      <ComplianceTermsPrompt>
        {children}
        <ComplianceDisclaimer className="max-w-7xl mx-auto px-4" />
      </ComplianceTermsPrompt>
    );
  }

  const isHr = area === 'hr_toolkit';
  return (
    <div className="max-w-lg mx-auto mt-20 text-center" data-testid="compliance-gate">
      <div className="w-16 h-16 bg-amber-100 rounded-full flex items-center justify-center mx-auto mb-4">
        <Lock className="w-8 h-8 text-amber-600" />
      </div>
      {denial === 'plan' ? (
        <>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">
            {isHr ? 'HR Toolkit' : 'Compliance Autopilot'}
          </h1>
          <p className="text-gray-500 mb-6">
            {isHr
              ? 'The HR Toolkit is included with the Elite plan and Jenny Exec Admin.'
              : 'Compliance tools are included with the Elite plan, the Compliance Autopilot add-on ($29/mo) and Jenny Exec Admin.'}
          </p>
          <Link
            href="/pricing"
            className="inline-block px-6 py-3 bg-orange-500 text-white font-bold rounded-lg hover:bg-orange-600 transition-colors no-underline"
          >
            View Plans & Add-ons
          </Link>
        </>
      ) : (
        <>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Owners and admins only</h1>
          <p className="text-gray-500 mb-6">
            This page holds pay, classification and HR records. Ask your company owner for admin access.
          </p>
          <Link
            href="/dashboard"
            className="inline-block px-6 py-3 bg-navy-500 text-white font-bold rounded-lg transition-colors no-underline"
          >
            Back to Dashboard
          </Link>
        </>
      )}
    </div>
  );
}
