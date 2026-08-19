import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';

const CHANNEL_URL = 'https://whatsapp.com/channel/0029Vb8omRh5fM5epo1EwH2l';
const SHARE_TEXT  = 'Join the Partridg3 WhatsApp Channel for independent financial planning insights: ' + CHANNEL_URL;
const WA_FORWARD  = `https://wa.me/?text=${encodeURIComponent(SHARE_TEXT)}`;

export default function WhatsAppChannel() {
  const [open, setOpen]     = useState(false);
  const [copied, setCopied] = useState(false);

  async function share() {
    if (navigator.share) {
      try { await navigator.share({ title: 'Partridg3 WhatsApp Channel', text: SHARE_TEXT, url: CHANNEL_URL }); return; }
      catch { /* user cancelled — fall through to copy */ }
    }
    await navigator.clipboard.writeText(CHANNEL_URL);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  return (
    <>
      {/* Trigger button — sits in bottom nav */}
      <button
        onClick={() => setOpen(true)}
        className="flex-1 flex flex-col items-center gap-0.5 py-3 text-[10px] font-semibold"
        style={{ color: '#128C7E' }}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
          <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/>
          <path d="M12 0C5.373 0 0 5.373 0 12c0 2.127.556 4.122 1.528 5.855L.057 23.882a.5.5 0 0 0 .611.61l6.098-1.488A11.954 11.954 0 0 0 12 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 22c-1.907 0-3.686-.523-5.204-1.433l-.374-.22-3.862.942.973-3.785-.243-.389A9.937 9.937 0 0 1 2 12C2 6.477 6.477 2 12 2s10 4.477 10 10-4.477 10-10 10z"/>
        </svg>
        Channel
      </button>

      {/* Modal overlay */}
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center"
          style={{ background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(6px)' }}
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-t-3xl p-6 pb-10 flex flex-col items-center gap-5"
            style={{ background: '#fff' }}
            onClick={e => e.stopPropagation()}
          >
            {/* Drag handle */}
            <div className="w-10 h-1 rounded-full" style={{ background: '#E5E7EB' }} />

            <div className="text-center">
              <div className="font-bold text-base" style={{ color: '#0D2C1A' }}>Partridg3 WhatsApp Channel</div>
              <div className="text-xs mt-1" style={{ color: '#6B7280' }}>Scan to join · or share the link below</div>
            </div>

            {/* QR code */}
            <div className="p-4 rounded-2xl" style={{ background: '#F9FAFB', border: '1px solid #E5E7EB' }}>
              <QRCodeSVG
                value={CHANNEL_URL}
                size={180}
                fgColor="#0D2C1A"
                bgColor="#F9FAFB"
                level="M"
              />
            </div>

            {/* Actions */}
            <a
              href={CHANNEL_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-3 rounded-xl text-center font-bold text-sm text-white"
              style={{ background: '#128C7E' }}
            >
              Join Channel
            </a>

            <div className="w-full flex gap-3">
              <a
                href={WA_FORWARD}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 py-2.5 rounded-xl text-center font-semibold text-sm"
                style={{ background: '#F0FDF4', color: '#128C7E', border: '1px solid #BBF7D0' }}
              >
                📤 Send to Contact
              </a>
              <button
                onClick={share}
                className="flex-1 py-2.5 rounded-xl font-semibold text-sm"
                style={{ background: '#F9FAFB', color: '#374151', border: '1px solid #E5E7EB' }}
              >
                {copied ? '✓ Copied!' : '🔗 Copy Link'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
