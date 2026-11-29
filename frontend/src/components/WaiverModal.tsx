'use client';

import { useState } from 'react';
import { Check, Copy, FileCheck2, X } from 'lucide-react';
import type { WaiverBriefResponse } from '../../../API_CONTRACT';

interface WaiverModalProps {
  brief: WaiverBriefResponse | null;
  loading: boolean;
  onClose: () => void;
}

export default function WaiverModal({ brief, loading, onClose }: WaiverModalProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!brief) return;
    try {
      await navigator.clipboard.writeText(brief.bodyMarkdown);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <FileCheck2 className="h-5 w-5 text-violet-600" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Donor Stock Reallocation Request</h2>
              <p className="text-xs text-slate-500">Ready-to-send letter to move restricted stock to higher-need districts</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close waiver modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {loading ? (
            <p className="text-sm text-slate-500">Generating auditable donor waiver brief…</p>
          ) : brief ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-violet-200 bg-violet-50 p-3.5 text-xs leading-relaxed text-violet-900">
                {brief.summary}
              </div>
              <pre className="whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-4 font-sans text-xs leading-relaxed text-slate-800">
                {brief.bodyMarkdown}
              </pre>
            </div>
          ) : (
            <p className="text-sm text-rose-600">Unable to load waiver brief.</p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-5 py-3">
          <button
            type="button"
            onClick={handleCopy}
            disabled={!brief}
            className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied Brief' : 'Copy for Donor'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
