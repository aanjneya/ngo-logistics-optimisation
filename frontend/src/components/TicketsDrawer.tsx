'use client';

import { useState } from 'react';
import { CheckCircle2, ExternalLink, MessageSquare, PackagePlus, Send, X } from 'lucide-react';
import type { NeedTicket, RegionCorridorId, Warehouse } from '../../../API_CONTRACT';

interface TicketsDrawerProps {
  corridor: RegionCorridorId;
  tickets: NeedTicket[];
  warehouses: Warehouse[];
  onClose: () => void;
  onParseTicket: (rawText: string) => Promise<void>;
  onFulfillTicket: (ticketId: string, warehouseId?: string) => Promise<void>;
}

const SAMPLE_MESSAGES: Record<RegionCorridorId, string> = {
  south_asia_up_bihar:
    'Urgent: Bahraich school kitchen running out in 4 days — need 7,500 kg wheat flour before monsoon floods cut the highway.',
  east_africa_kenya:
    'Urgent: Wajir clinic needs 6,500 kg rice immediately before road floods cut access!',
};

export default function TicketsDrawer({
  corridor,
  tickets,
  warehouses,
  onClose,
  onParseTicket,
  onFulfillTicket,
}: TicketsDrawerProps) {
  const [rawText, setRawText] = useState(SAMPLE_MESSAGES[corridor]);
  const [submitting, setSubmitting] = useState(false);
  const [fulfillingId, setFulfillingId] = useState<string | null>(null);

  const whMap = new Map(warehouses.map((w) => [w.id, w]));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rawText.trim()) return;
    setSubmitting(true);
    try {
      await onParseTicket(rawText.trim());
      setRawText('');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFulfill = async (ticket: NeedTicket) => {
    setFulfillingId(ticket.id);
    try {
      await onFulfillTicket(ticket.id, ticket.matchedWarehouseId);
    } finally {
      setFulfillingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-[1000] flex justify-end bg-slate-900/30 backdrop-blur-xs">
      <div className="flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <MessageSquare className="h-5 w-5 text-emerald-600" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">NGO Surplus &amp; Need Network</h2>
              <p className="text-xs text-slate-500">Swap near-expiry surplus &amp; match WhatsApp tickets</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close tickets drawer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="border-b border-slate-200 bg-slate-50 p-4">
          <label className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
            <PackagePlus className="h-3.5 w-3.5" />
            WhatsApp / SMS Field Intake
          </label>
          <textarea
            rows={3}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder="Paste a field coordinator message (item, kg, district)…"
            className="w-full rounded-xl border border-slate-300 bg-white p-2.5 text-xs text-slate-900 placeholder-slate-400 focus:border-emerald-500 focus:outline-none"
          />
          <div className="mt-2 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setRawText(SAMPLE_MESSAGES[corridor])}
              className="text-[11px] text-slate-500 underline hover:text-slate-800"
            >
              Load sample text
            </button>
            <button
              type="submit"
              disabled={submitting || !rawText.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              {submitting ? 'Matching…' : 'Parse & Match'}
            </button>
          </div>
        </form>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {tickets.length === 0 ? (
            <p className="text-center text-xs text-slate-400">No active tickets in this cluster.</p>
          ) : (
            tickets.map((t) => {
              const matchedWh = t.matchedWarehouseId ? whMap.get(t.matchedWarehouseId) : undefined;
              const isFulfilled = t.status === 'fulfilled';
              return (
                <div
                  key={t.id}
                  className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-[10px] text-slate-400">{t.id}</span>
                      <h3 className="text-xs font-semibold text-slate-900">{t.ngoName}</h3>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                        isFulfilled
                          ? 'bg-emerald-100 text-emerald-700'
                          : t.urgency === 'critical'
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-amber-100 text-amber-700'
                      }`}
                    >
                      {isFulfilled ? 'Fulfilled' : t.urgency}
                    </span>
                  </div>

                  <p className="mt-1.5 text-xs text-slate-700">
                    Needs <strong>{Math.round(t.quantityKg).toLocaleString()} kg</strong> of{' '}
                    <strong>{t.item}</strong>
                  </p>

                  {matchedWh && (
                    <p className="mt-1 text-[11px] text-blue-700">
                      Matched surplus hub: <strong>{matchedWh.hubName}</strong>
                    </p>
                  )}

                  <div className="mt-3 flex items-center gap-2">
                    <a
                      href={t.whatsappUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-medium text-emerald-700 hover:bg-emerald-100"
                    >
                      <ExternalLink className="h-3 w-3" />
                      WhatsApp
                    </a>
                    {!isFulfilled ? (
                      <button
                        type="button"
                        onClick={() => handleFulfill(t)}
                        disabled={fulfillingId === t.id}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        {fulfillingId === t.id ? 'Dispatching…' : 'Fulfill & Ship'}
                      </button>
                    ) : (
                      <span className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 font-mono text-[10px] text-emerald-700">
                        OTP #{t.id.slice(-3)}9 · VERIFIED
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
