import { useRef, useState, useEffect } from 'react';

const TYPE_LABELS: Record<string, string> = {
  FNA:               'Financial Needs Analysis',
  ROA:               'Record of Advice',
  TRANSFER_CONSENT:  'Transfer of Consent',
  DEBICHECK_MANDATE: 'DebiCheck Mandate',
  MEETING_SUMMARY:   'Meeting Summary',
  COMPLIANCE_PACK:   'Compliance Pack',
  OTHER:             'Document',
};

interface Props {
  signerName: string;
  documentTitle: string;
  documentType: string;
  onConfirm: (dataUrl: string) => void;
  onCancel: () => void;
}

export default function SignaturePad({ signerName, documentTitle, documentType, onConfirm, onCancel }: Props) {
  const canvasRef    = useRef<HTMLCanvasElement>(null);
  const lastPt       = useRef<{ x: number; y: number } | null>(null);
  const [drawing,    setDrawing]    = useState(false);
  const [hasStrokes, setHasStrokes] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr  = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width  = rect.width  * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);
    ctx.strokeStyle = '#1A2E26';
    ctx.lineWidth   = 2.5;
    ctx.lineCap     = 'round';
    ctx.lineJoin    = 'round';
  }, []);

  function pt(e: React.PointerEvent<HTMLCanvasElement>) {
    const r = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function onDown(e: React.PointerEvent<HTMLCanvasElement>) {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrawing(true);
    lastPt.current = pt(e);
  }

  function onMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx || !lastPt.current) return;
    const cur = pt(e);
    ctx.beginPath();
    ctx.moveTo(lastPt.current.x, lastPt.current.y);
    ctx.lineTo(cur.x, cur.y);
    ctx.stroke();
    lastPt.current = cur;
    if (!hasStrokes) setHasStrokes(true);
  }

  function onUp() { setDrawing(false); lastPt.current = null; }

  function clear() {
    const canvas = canvasRef.current;
    const ctx    = canvas?.getContext('2d');
    if (!ctx || !canvas) return;
    const dpr = window.devicePixelRatio || 1;
    ctx.clearRect(0, 0, canvas.width / dpr, canvas.height / dpr);
    setHasStrokes(false);
  }

  return (
    <div
      onClick={(e) => { if (e.target === e.currentTarget) onCancel(); }}
      style={{
        position: 'fixed', inset: 0, zIndex: 100,
        background: 'rgba(0,0,0,0.55)',
        backdropFilter: 'blur(6px)',
        WebkitBackdropFilter: 'blur(6px)',
        display: 'flex', alignItems: 'flex-end',
      }}
    >
      <div style={{
        width: '100%',
        background: '#fff',
        borderRadius: '20px 20px 0 0',
        padding: '20px 20px',
        paddingBottom: 'calc(20px + env(safe-area-inset-bottom))',
        boxShadow: '0 -8px 40px rgba(0,0,0,0.18)',
      }}>
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
          <div>
            <div style={{ fontSize: 10, color: '#92400E', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 3 }}>
              {TYPE_LABELS[documentType] ?? 'Document'}
            </div>
            <div style={{ fontSize: 17, fontWeight: 700, color: '#1A2E26', lineHeight: 1.2 }}>{documentTitle}</div>
          </div>
          <button
            onClick={onCancel}
            style={{ fontSize: 22, color: '#9CA3AF', background: 'none', border: 'none', cursor: 'pointer', lineHeight: 1, padding: '0 4px', marginTop: -2 }}>
            ×
          </button>
        </div>

        {/* Canvas */}
        <div style={{ position: 'relative', marginBottom: 6 }}>
          <canvas
            ref={canvasRef}
            style={{
              width: '100%', height: 160,
              border: hasStrokes ? '1.5px solid #D1D5DB' : '1.5px dashed #D1D5DB',
              borderRadius: 12,
              background: '#FAFAFA',
              touchAction: 'none',
              cursor: 'crosshair',
              display: 'block',
            }}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerLeave={onUp}
          />
          {!hasStrokes && (
            <div style={{
              position: 'absolute', inset: 0,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              pointerEvents: 'none',
            }}>
              <span style={{ fontSize: 13, color: '#D1D5DB' }}>Draw your signature here</span>
            </div>
          )}
        </div>

        {/* Clear */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 10 }}>
          <button
            onClick={clear}
            style={{ fontSize: 12, color: '#9CA3AF', background: 'none', border: 'none', cursor: 'pointer', padding: '4px 0' }}>
            Clear
          </button>
        </div>

        {/* Legal notice */}
        <div style={{
          fontSize: 10, color: '#9CA3AF', lineHeight: 1.55, marginBottom: 16,
          padding: '10px 12px', background: '#F9FAFB', borderRadius: 10,
        }}>
          By signing, <strong style={{ color: '#6B7280' }}>{signerName}</strong> confirms this is their legally
          binding electronic signature under the Electronic Communications and Transactions Act No. 25 of 2002.
          The date, time, and device are recorded as part of this record.
        </div>

        {/* CTA */}
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            onClick={onCancel}
            style={{
              flex: 1, padding: 13, border: '1px solid #E5E7EB',
              borderRadius: 13, background: '#fff',
              fontSize: 14, color: '#6B7280', cursor: 'pointer', fontWeight: 500,
            }}>
            Cancel
          </button>
          <button
            onClick={() => { if (canvasRef.current && hasStrokes) onConfirm(canvasRef.current.toDataURL('image/png')); }}
            disabled={!hasStrokes}
            style={{
              flex: 2, padding: 13, borderRadius: 13, border: 'none',
              background: hasStrokes ? 'linear-gradient(135deg,#059669,#047857)' : '#E5E7EB',
              fontSize: 14, fontWeight: 700,
              color: hasStrokes ? '#fff' : '#9CA3AF',
              cursor: hasStrokes ? 'pointer' : 'not-allowed',
              boxShadow: hasStrokes ? '0 4px 16px rgba(5,150,105,0.3)' : 'none',
              transition: 'all 0.2s',
            }}>
            Sign Document
          </button>
        </div>
      </div>
    </div>
  );
}
