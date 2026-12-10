import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useCurrentClient } from '../hooks/useCurrentClient';

// Maximum file size: 10 MB
const MAX_BYTES = 10 * 1024 * 1024;

interface UploadedQuote {
  id: string;
  file_name: string;
  created_at: string;
  analysis_status: string;
  shared_with_client: boolean;
}

export default function CompetingQuote() {
  const navigate = useNavigate();
  const fileRef  = useRef<HTMLInputElement>(null);
  const { user, saId, loading: clientLoading } = useCurrentClient();

  const [fnaId, setFnaId]         = useState<string | null>(null);
  const [quotes, setQuotes]       = useState<UploadedQuote[]>([]);
  const [loading, setLoading]     = useState(true);
  const [uploading, setUploading] = useState(false);
  const [drag, setDrag]           = useState(false);
  const [note, setNote]           = useState('');
  const [done, setDone]           = useState(false);

  // ── Load current user + their most recent FNA ──
  useEffect(() => {
    if (clientLoading) return;
    async function init() {
      if (!user) { navigate('/login'); return; }
      if (!saId) { setLoading(false); return; }

      // Look up most recent FNA for this client
      const { data: fnaData } = await supabase
        .from('fna_records')
        .select('id')
        .eq('client_sa_id', saId)
        .order('created_at', { ascending: false })
        .limit(1)
        .single();

      if (fnaData?.id) {
        setFnaId(fnaData.id);

        // Load any quotes this client has already submitted
        const { data: quoteData } = await supabase
          .from('fna_quotes')
          .select('id,file_name,created_at,analysis_status,shared_with_client')
          .eq('fna_id', fnaData.id)
          .eq('source', 'client')
          .order('created_at', { ascending: false });

        if (quoteData) setQuotes(quoteData as UploadedQuote[]);
      }
      setLoading(false);
    }
    init();
  }, [clientLoading, user, saId, navigate]);

  async function handleFile(file: File) {
    if (file.type !== 'application/pdf') { alert('Please upload a PDF file.'); return; }
    if (file.size > MAX_BYTES)           { alert('File must be under 10 MB.'); return; }
    if (!saId || !fnaId)                 { alert('No active financial plan found. Please contact your adviser.'); return; }

    setUploading(true);

    const quoteId  = crypto.randomUUID();
    const filePath = `${fnaId}/${quoteId}.pdf`;

    const { error: storageErr } = await supabase.storage
      .from('quote-documents')
      .upload(filePath, file, { contentType: 'application/pdf' });

    if (storageErr) { alert('Upload failed. Please try again.'); setUploading(false); return; }

    const { error: dbErr } = await supabase.from('fna_quotes').insert({
      id:              quoteId,
      fna_id:          fnaId,
      client_sa_id:    saId,
      source:          'client',
      file_path:       filePath,
      file_name:       file.name,
      file_size_bytes: file.size,
      adviser_notes:   note.trim() || null,
    });

    if (dbErr) { alert('Could not submit quote. Please try again.'); setUploading(false); return; }

    setDone(true);
    setNote('');
    setUploading(false);
  }

  const STATUS_LABEL: Record<string, string> = {
    pending:    'Received by your adviser',
    processing: 'Being reviewed',
    complete:   'Review complete',
    failed:     'Could not be processed',
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="w-8 h-8 rounded-full border-2 border-emerald-500 border-t-transparent animate-spin" />
      </div>
    );
  }

  return (
    <div className="px-4 py-6 max-w-lg mx-auto">

      {/* Back */}
      <button onClick={() => navigate('/dashboard')}
        className="flex items-center gap-1.5 text-xs mb-5"
        style={{ color: 'var(--text-2)' }}>
        ← Back
      </button>

      {/* Header */}
      <div className="mb-5">
        <div className="flex items-center gap-3 mb-1">
          <div className="w-10 h-10 rounded-2xl flex items-center justify-center text-xl"
            style={{ background: 'rgba(5,150,105,0.12)', border: '1px solid rgba(5,150,105,0.2)' }}>
            📄
          </div>
          <div>
            <h1 className="text-xl font-bold leading-tight" style={{ color: 'var(--deep)' }}>
              Submit a Quote for Review
            </h1>
            <p className="text-[11px]" style={{ color: 'var(--text-2)' }}>
              Share a quote you've received from another adviser
            </p>
          </div>
        </div>
      </div>

      {/* Client guardrail */}
      <div className="rounded-2xl p-4 mb-5"
        style={{ background: 'rgba(5,150,105,0.05)', border: '1.5px solid rgba(5,150,105,0.2)' }}>
        <div className="flex items-start gap-3">
          <span className="text-base flex-shrink-0 mt-0.5">ℹ️</span>
          <div>
            <p className="text-[11px] font-bold mb-1" style={{ color: '#065F46' }}>
              For your adviser's review only
            </p>
            <p className="text-[11px] leading-relaxed" style={{ color: '#047857' }}>
              Uploading a quote here sends it to your adviser so they can review it alongside your existing
              financial plan. This is not financial advice. Your adviser will contact you with their
              professional view. Please do not make any financial decisions based on this submission alone.
            </p>
          </div>
        </div>
      </div>

      {!fnaId ? (
        <div className="rounded-2xl p-6 text-center"
          style={{ background: 'rgba(5,150,105,0.04)', border: '1px dashed rgba(5,150,105,0.2)' }}>
          <p className="text-sm font-semibold mb-2" style={{ color: '#0F1E19' }}>
            No active financial plan on file
          </p>
          <p className="text-xs mb-4" style={{ color: '#9CA3AF' }}>
            Your adviser needs to start your Financial Needs Analysis first.
            Please contact them to enable this feature.
          </p>
          <a href={`https://wa.me/${import.meta.env.VITE_WA_NUMBER ?? '27718810266'}`}
            className="text-xs font-semibold" style={{ color: '#059669' }}>
            Message your adviser on WhatsApp →
          </a>
        </div>
      ) : done ? (
        /* Success state */
        <div className="text-center py-8">
          <div className="text-5xl mb-4">✅</div>
          <h2 className="text-lg font-bold mb-2" style={{ color: '#0F1E19' }}>Quote submitted</h2>
          <p className="text-sm mb-6" style={{ color: '#4A6B5E' }}>
            Your adviser has been notified and will review this quote. They'll reach out to discuss.
          </p>
          <button
            onClick={() => setDone(false)}
            className="w-full py-3 rounded-2xl text-sm font-semibold mb-3"
            style={{ background: 'rgba(5,150,105,0.08)', color: '#059669', border: '1px solid rgba(5,150,105,0.2)' }}>
            Submit another quote
          </button>
          <button
            onClick={() => navigate('/dashboard')}
            className="w-full py-3 rounded-2xl text-sm font-semibold"
            style={{ background: 'linear-gradient(135deg,#059669,#047857)', color: '#fff' }}>
            Back to dashboard
          </button>
        </div>
      ) : (
        <>
          {/* Note to adviser */}
          <div className="mb-4">
            <label className="block text-xs font-semibold mb-2" style={{ color: '#4A6B5E' }}>
              Message to your adviser (optional)
            </label>
            <textarea
              value={note}
              onChange={e => setNote(e.target.value)}
              placeholder="e.g. I received this quote from FNB Insure and wanted your thoughts before I decide..."
              rows={3}
              className="w-full rounded-2xl px-4 py-3 text-sm resize-none"
              style={{ background: 'rgba(5,150,105,0.04)', border: '1px solid rgba(5,150,105,0.2)', color: '#0F1E19', outline: 'none' }}
            />
          </div>

          {/* Upload zone */}
          <div
            className="rounded-2xl p-6 text-center mb-4 transition-all"
            style={{
              border: drag ? '2px dashed #059669' : '2px dashed rgba(5,150,105,0.25)',
              background: drag ? 'rgba(5,150,105,0.06)' : 'rgba(5,150,105,0.02)',
              cursor: uploading ? 'not-allowed' : 'pointer',
            }}
            onClick={() => !uploading && fileRef.current?.click()}
            onDragOver={e => { e.preventDefault(); setDrag(true); }}
            onDragLeave={() => setDrag(false)}
            onDrop={e => { e.preventDefault(); setDrag(false); handleFile(e.dataTransfer.files[0]); }}
          >
            <input ref={fileRef} type="file" accept="application/pdf" className="hidden"
              onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); }} />
            {uploading ? (
              <div className="flex items-center justify-center gap-2">
                <div className="w-4 h-4 rounded-full border-2 border-emerald-500 border-t-transparent animate-spin" />
                <span className="text-sm" style={{ color: '#059669' }}>Uploading…</span>
              </div>
            ) : (
              <>
                <div className="text-3xl mb-2">📄</div>
                <p className="text-sm font-semibold mb-1" style={{ color: '#059669' }}>Drop PDF quote here</p>
                <p className="text-xs" style={{ color: '#9CA3AF' }}>or tap to browse · PDF only · max 10 MB</p>
              </>
            )}
          </div>
        </>
      )}

      {/* Previously submitted quotes */}
      {quotes.length > 0 && (
        <div className="mt-6">
          <p className="text-xs font-semibold mb-3" style={{ color: '#4A6B5E' }}>
            Previously submitted quotes
          </p>
          <div className="space-y-2">
            {quotes.map(q => (
              <div key={q.id} className="flex items-center justify-between p-3 rounded-2xl"
                style={{ background: 'rgba(5,150,105,0.04)', border: '1px solid rgba(5,150,105,0.12)' }}>
                <div>
                  <p className="text-xs font-semibold truncate max-w-[180px]" style={{ color: '#0F1E19' }}>
                    {q.file_name}
                  </p>
                  <p className="text-[10px]" style={{ color: '#9CA3AF' }}>
                    {new Date(q.created_at).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </p>
                </div>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full"
                  style={{ background: 'rgba(5,150,105,0.1)', color: '#059669' }}>
                  {STATUS_LABEL[q.analysis_status] ?? q.analysis_status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
