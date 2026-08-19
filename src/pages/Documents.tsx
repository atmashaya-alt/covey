import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useCurrentClient } from '../hooks/useCurrentClient';
import { useSignedFiles } from '../hooks/useSignedFiles';

type RecordLink = {
  key: string; label: string; icon: string; desc: string; href: string;
  status: 'ready' | 'pending';
  statusLabel: string;
};

type Doc = {
  id: string;
  document_type: string;
  document_name?: string;
  status: string;
  sent_at?: string;
  received_at?: string;
  signed_at?: string;
  notes?: string;
};

const DOC_META: Record<string, { label: string; icon: string; desc: string }> = {
  DISCLOSURE:       { label: 'Disclosure Document',      icon: '📋', desc: 'FAIS disclosure of your adviser\'s capacity and FSP number' },
  ID_COPY:          { label: 'ID Copy',                  icon: '🪪', desc: 'Certified copy of your South African identity document' },
  PROOF_OF_ADDRESS: { label: 'Proof of Address',         icon: '🏠', desc: 'Utility bill or bank statement showing your address' },
  BANK_STATEMENT:   { label: 'Bank Statement',           icon: '🏦', desc: '3-month bank statement for underwriting purposes' },
  MEDICAL:          { label: 'Medical Records',          icon: '🏥', desc: 'Medical history or examination results if required' },
  FNA:              { label: 'Financial Needs Analysis', icon: '📊', desc: 'Your completed FNA document' },
  ROA:              { label: 'Record of Advice',         icon: '📄', desc: 'The formal record of the advice provided to you' },
  COMPLIANCE_PACK:  { label: 'Compliance Pack',          icon: '🗂️', desc: 'Full compliance documentation for your file' },
  POLICY_SCHEDULE:  { label: 'Policy Schedule',          icon: '📜', desc: 'Your official policy schedule from the insurer' },
  OTHER:            { label: 'Other Document',           icon: '📎', desc: 'Additional supporting documentation' },
};

const STATUS_META: Record<string, { label: string; color: string; bg: string }> = {
  PENDING:     { label: 'Pending',     color: '#92400E', bg: '#FEF3C7' },
  SENT:        { label: 'Sent to You', color: '#1D4ED8', bg: '#DBEAFE' },
  RECEIVED:    { label: 'Received',    color: '#5B21B6', bg: '#EDE9FE' },
  SIGNED:      { label: 'Signed',      color: '#065F46', bg: '#D1FAE5' },
  OUTSTANDING: { label: 'Outstanding', color: '#B91C1C', bg: '#FEE2E2' },
  WAIVED:      { label: 'Waived',      color: '#374151', bg: '#F3F4F6' },
};

// Every document a client can upload from Covey lands here — nowhere else.
// Each category keeps the same bucket/folder a previous per-page uploader
// used, so nothing on the adviser side that already reads these paths breaks.
const UPLOAD_CATEGORIES: { key: string; label: string; icon: string; bucket: string; prefix: (saId: string) => string }[] = [
  { key: 'life',           label: 'Life & Risk Cover',              icon: '🛡️', bucket: 'policy-schedules',   prefix: saId => `life/${saId}` },
  { key: 'short-term',     label: 'Short-term Insurance',           icon: '🏠', bucket: 'policy-schedules',   prefix: saId => `short-term/${saId}` },
  { key: 'group-benefits', label: 'Group / Employer Benefits',      icon: '🏢', bucket: 'policy-schedules',   prefix: saId => `group-benefits/${saId}` },
  { key: 'fna',            label: 'FNA / Existing Cover Statement', icon: '📊', bucket: 'benefits-statements', prefix: saId => saId },
  { key: 'other',          label: 'Other Document',                 icon: '📎', bucket: 'policy-schedules',   prefix: saId => `other/${saId}` },
];

export default function Documents() {
  const navigate = useNavigate();
  const { user, saId, loading: clientLoading } = useCurrentClient();
  const [docs, setDocs]       = useState<Doc[]>([]);
  const [records, setRecords] = useState<RecordLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [fna, setFna]         = useState<{ id: string; adviser_id: string } | null>(null);
  const [clientName, setClientName] = useState<string | undefined>();

  const [uploadCat, setUploadCat] = useState(UPLOAD_CATEGORIES[0].key);
  const [uploading, setUploading] = useState(false);
  const [uploadMsg, setUploadMsg] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const cat = UPLOAD_CATEGORIES.find(c => c.key === uploadCat)!;
  const { files: uploadedFiles, refresh: refreshUploads } = useSignedFiles(cat.bucket, saId ? cat.prefix(saId) : null);

  async function uploadDoc(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !saId) return;
    setUploading(true);
    const path = `${cat.prefix(saId)}/${Date.now()}_${file.name}`;
    const { error } = await supabase.storage.from(cat.bucket).upload(path, file, { upsert: true });
    if (!error) {
      await refreshUploads();
      // Only the FNA category notifies the adviser — it feeds an active
      // review (existing-cover verification), unlike the other categories
      // which are just filed for reference.
      if (uploadCat === 'fna' && fna) {
        const userName = (user?.user_metadata?.full_name as string | undefined) || clientName || 'Client';
        await supabase.from('fna_client_notifications').insert({
          fna_id:         fna.id,
          adviser_id:     fna.adviser_id,
          client_sa_id:   saId,
          client_name:    clientName ?? saId,
          message:        `${userName} uploaded a benefits statement for review. Check storage: benefits-statements/${path}`,
          fields_updated: ['Benefits Statement'],
          read:           false,
        });
        setUploadMsg('Uploaded. Your adviser will review it and update your FNA.');
        setTimeout(() => setUploadMsg(''), 6000);
      }
      // Life-cover pilot: only PDFs in the Life & Risk Cover category get
      // auto-extracted. Best-effort — a failure here (e.g. a scanned image,
      // or extraction just not landing anything readable) just means the
      // adviser reviews the raw upload manually, same as before this existed.
      if (uploadCat === 'life' && file.type === 'application/pdf') {
        supabase.functions.invoke('extract-policy-schedule', { body: { document_path: path } }).catch(() => {});
      }
    }
    setUploading(false);
    if (fileRef.current) fileRef.current.value = '';
  }

  async function deleteUpload(f: { path: string }) {
    await supabase.storage.from(cat.bucket).remove([f.path]);
    await refreshUploads();
  }

  useEffect(() => {
    if (clientLoading) return;
    if (!saId) return;
    async function load() {
      const [docsRes, fnaRes, clientRes] = await Promise.all([
        supabase.from('client_documents').select('*').eq('sa_id_number', saId).order('created_at', { ascending: true }),
        supabase.from('fna_records').select('id, adviser_id').eq('client_sa_id', saId).order('created_at', { ascending: false }).limit(1).maybeSingle(),
        supabase.from('clients').select('full_name').eq('sa_id_number', saId).maybeSingle(),
      ]);
      setDocs((docsRes.data as Doc[]) || []);
      if (fnaRes.data) setFna(fnaRes.data as { id: string; adviser_id: string });
      setClientName((clientRes.data as { full_name?: string } | null)?.full_name);

      // Signed disclosures and the quotes/recommendation acknowledgement
      // already exist as full pages (Disclosures.tsx, Acknowledgement.tsx) —
      // they just weren't linked from anywhere a client would find them.
      const fnaId = fnaRes.data?.id as string | undefined;
      const links: RecordLink[] = [];
      if (fnaId) {
        const [discRes, cmpRes] = await Promise.all([
          supabase.from('underwriting_disclosures').select('client_confirmed, client_confirmed_at').eq('fna_id', fnaId).maybeSingle(),
          supabase.from('fna_policy_comparisons').select('id', { count: 'exact', head: true }).eq('fna_id', fnaId).eq('locked', true),
        ]);
        if (discRes.data) {
          links.push({
            key: 'disclosures', label: 'Your Disclosures', icon: '📋',
            desc: discRes.data.client_confirmed
              ? `Signed ${new Date(discRes.data.client_confirmed_at as string).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric' })}`
              : 'Awaiting your review and signature',
            href: '/disclosures',
            status: discRes.data.client_confirmed ? 'ready' : 'pending',
            statusLabel: discRes.data.client_confirmed ? 'Signed' : 'Action needed',
          });
        }
        if ((cmpRes.count ?? 0) > 0) {
          links.push({
            key: 'quotes', label: 'Your Quotes & Recommendation', icon: '📊',
            desc: 'Compare your options and review your adviser\'s recommendation',
            href: `/acknowledgement/${fnaId}`,
            status: 'ready', statusLabel: 'Ready to view',
          });
        }
      }
      setRecords(links);
      setLoading(false);
    }
    load();
  }, [saId, clientLoading]);

  const signed    = docs.filter(d => d.status === 'SIGNED').length;
  const pending   = docs.filter(d => ['PENDING','OUTSTANDING'].includes(d.status)).length;

  function fmt(iso?: string) {
    if (!iso) return '';
    return new Date(iso).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short' });
  }

  if (loading) return (
    <div className="px-4 pt-6 max-w-lg mx-auto space-y-3">
      {Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-20 bg-gray-100 rounded-2xl animate-pulse" />)}
    </div>
  );

  const KYC_TYPES = ['ID_COPY', 'PROOF_OF_ADDRESS', 'BANK_STATEMENT'];
  const kycDocs   = KYC_TYPES.map(t => ({
    type: t,
    meta: DOC_META[t],
    doc:  docs.find(d => d.document_type === t),
  }));
  const kycComplete = kycDocs.every(k => k.doc && ['SIGNED','RECEIVED'].includes(k.doc.status));

  return (
    <div className="px-4 pt-6 pb-4 max-w-lg mx-auto">
      <div className="mb-5">
        <h1 className="text-xl font-bold text-[#1A2E26]">Documents</h1>
        <p className="text-gray-400 text-sm mt-1">Status of all documents in your file.</p>
      </div>

      {/* Upload — the one place in Covey a client can add a document */}
      <div className="card p-4 mb-5">
        <div className="text-[10px] font-bold uppercase tracking-wider mb-3 text-gray-400">Upload a Document</div>

        <div className="flex flex-wrap gap-1.5 mb-3">
          {UPLOAD_CATEGORIES.map(c => (
            <button
              key={c.key}
              onClick={() => setUploadCat(c.key)}
              className="text-[11px] font-semibold px-2.5 py-1.5 rounded-xl flex items-center gap-1.5 transition-colors"
              style={{
                background: uploadCat === c.key ? '#ECFDF5' : '#F9FAFB',
                color: uploadCat === c.key ? '#059669' : '#6B7280',
                border: uploadCat === c.key ? '1px solid #A7F3D0' : '1px solid #E5E7EB',
              }}
            >
              <span>{c.icon}</span>{c.label}
            </button>
          ))}
        </div>

        {uploadMsg && (
          <div className="mb-3 px-3 py-2 rounded-xl text-xs" style={{ background: '#F0FDF4', border: '1px solid #A7F3D0', color: '#065F46' }}>
            ✓ {uploadMsg}
          </div>
        )}

        {uploadedFiles.length > 0 && (
          <div className="space-y-1.5 mb-3">
            {uploadedFiles.map(f => (
              <div key={f.path} className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl"
                style={{ background: '#F9FAFB', border: '1px solid #E5E7EB' }}>
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-base flex-shrink-0">📄</span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate text-[#1A2E26]">{f.name.replace(/^\d+_/, '')}</div>
                    <div className="text-[10px] text-gray-400">{(f.size / 1024).toFixed(0)} KB</div>
                  </div>
                </div>
                <div className="flex gap-3 flex-shrink-0">
                  <a href={f.url} target="_blank" rel="noreferrer" className="text-[10px] font-semibold text-[#059669]">View</a>
                  <button onClick={() => deleteUpload(f)} className="text-[10px] text-gray-300 hover:text-red-400 transition-colors">✕</button>
                </div>
              </div>
            ))}
          </div>
        )}

        <input
          ref={fileRef}
          type="file"
          accept=".pdf,.jpg,.jpeg,.png,.webp,.heic"
          className="hidden"
          onChange={uploadDoc}
        />
        <button
          onClick={() => fileRef.current?.click()}
          disabled={uploading}
          className="w-full py-2.5 rounded-xl text-xs font-semibold border transition-colors"
          style={{ borderColor: '#A7F3D0', color: uploading ? '#6EE7B7' : '#059669', background: '#F0FDF4' }}
        >
          {uploading ? 'Uploading…' : `+ Upload ${cat.label}`}
        </button>
      </div>

      {/* My Records — the actual content, not just a status checklist */}
      {records.length > 0 && (
        <div className="mb-5">
          <div className="text-[10px] font-bold uppercase tracking-wider mb-2 text-gray-400">My Records</div>
          <div className="space-y-2">
            {records.map(r => (
              <button key={r.key} onClick={() => navigate(r.href)}
                className="w-full card p-4 flex items-center gap-3 text-left">
                <span className="text-2xl flex-shrink-0">{r.icon}</span>
                <div className="flex-1 min-w-0">
                  <div className="text-[#1A2E26] font-semibold text-sm">{r.label}</div>
                  <div className="text-gray-400 text-xs mt-0.5">{r.desc}</div>
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full flex-shrink-0 whitespace-nowrap"
                  style={{
                    color: r.status === 'ready' ? '#065F46' : '#92400E',
                    background: r.status === 'ready' ? '#D1FAE5' : '#FEF3C7',
                  }}>
                  {r.statusLabel}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* KYC Status */}
      <div className={`rounded-2xl p-4 mb-5 border ${kycComplete ? 'bg-[#ECFDF5] border-[#A7F3D0]' : 'bg-amber-50 border-amber-200'}`}>
        <div className="flex items-center justify-between mb-3">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider mb-0.5" style={{ color: kycComplete ? '#065F46' : '#92400E' }}>
              KYC Status
            </div>
            <div className={`text-sm font-bold ${kycComplete ? 'text-[#059669]' : 'text-amber-700'}`}>
              {kycComplete ? '✓ Identity Verified' : 'Verification Required'}
            </div>
          </div>
          <div className={`text-2xl ${kycComplete ? '' : 'animate-pulse'}`}>{kycComplete ? '🔒' : '🔓'}</div>
        </div>
        <div className="space-y-2">
          {kycDocs.map(({ type, meta, doc }) => {
            const status  = doc ? doc.status : 'OUTSTANDING';
            const sm      = STATUS_META[status] || { label: status, color: '#374151', bg: '#F3F4F6' };
            const isDone  = doc && ['SIGNED','RECEIVED'].includes(doc.status);
            return (
              <div key={type} className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-base leading-none">{meta.icon}</span>
                  <span className={`text-xs font-medium ${isDone ? 'text-[#065F46]' : 'text-amber-800'}`}>{meta.label}</span>
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full flex-shrink-0"
                  style={{ color: sm.color, background: sm.bg }}>
                  {isDone ? '✓ ' : ''}{sm.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Summary */}
      {docs.length > 0 && (
        <div className="grid grid-cols-2 gap-3 mb-5">
          <div className="bg-[#ECFDF5] rounded-xl p-3 text-center" style={{ boxShadow: '0 0 0 1px #A7F3D0' }}>
            <div className="text-2xl font-bold text-[#059669]">{signed}</div>
            <div className="text-[#065F46] text-xs font-medium">Signed / Complete</div>
          </div>
          <div className={`rounded-xl p-3 text-center ${pending > 0 ? 'bg-amber-50' : 'bg-[#F4F8F5]'}`} style={{ boxShadow: pending > 0 ? '0 0 0 1px #FDE68A' : '0 0 0 1px rgba(26,46,38,0.06)' }}>
            <div className={`text-2xl font-bold ${pending > 0 ? 'text-amber-600' : 'text-gray-300'}`}>{pending}</div>
            <div className={`text-xs font-medium ${pending > 0 ? 'text-amber-700' : 'text-gray-400'}`}>Outstanding</div>
          </div>
        </div>
      )}

      {docs.length === 0 ? (
        <div className="bg-white border border-gray-100 rounded-2xl p-8 text-center">
          <div className="text-4xl mb-3">📄</div>
          <div className="text-gray-400 text-sm">No documents on file yet.</div>
          <div className="coming-soon mt-3 inline-block pulse-soft">Your adviser is working on this</div>
        </div>
      ) : (
        <div className="space-y-3">
          {docs.map(doc => {
            const meta   = DOC_META[doc.document_type] || { label: doc.document_name || doc.document_type, icon: '📎', desc: '' };
            const status = STATUS_META[doc.status] || { label: doc.status, color: '#374151', bg: '#F3F4F6' };
            return (
              <div key={doc.id} className="card p-4">
                <div className="flex items-start gap-3">
                  <span className="text-2xl flex-shrink-0">{meta.icon}</span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-[#1A2E26] font-semibold text-sm">{meta.label}</div>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full flex-shrink-0 whitespace-nowrap"
                        style={{ color: status.color, background: status.bg }}>
                        {status.label}
                      </span>
                    </div>
                    <div className="text-gray-400 text-xs mt-0.5">{meta.desc}</div>
                    {doc.notes && <div className="text-gray-500 text-xs mt-1 italic">{doc.notes}</div>}
                    <div className="flex gap-3 mt-2 text-[10px] text-gray-300">
                      {doc.sent_at     && <span>Sent {fmt(doc.sent_at)}</span>}
                      {doc.received_at && <span>Received {fmt(doc.received_at)}</span>}
                      {doc.signed_at   && <span className="text-[#059669]">✓ Signed {fmt(doc.signed_at)}</span>}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="mt-4 bg-blue-50 border border-blue-100 rounded-2xl p-4">
        <div className="text-blue-700 text-xs">
          <strong>Outstanding documents?</strong> Your adviser will contact you via WhatsApp with instructions on what to provide and how to submit it.
        </div>
      </div>
    </div>
  );
}
