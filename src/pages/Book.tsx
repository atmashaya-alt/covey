import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useCurrentClient } from '../hooks/useCurrentClient';

type AdvailDay = {
  day_of_week: number;
  start_time: string;
  end_time: string;
  slot_duration_minutes: number;
  buffer_minutes: number;
  active: boolean;
};

type Slot = { start: string; end: string; label: string };

type MyAppointment = {
  id: string;
  client_name: string;
  appointment_type: string;
  start_at: string;
  end_at: string;
  status: string;
  is_referral: boolean;
  referral_name?: string;
  referral_relationship?: string;
};

type MyRequest = {
  id: string;
  appointment_type: string;
  requested_start: string;
  requested_end: string;
  is_referral: boolean;
  referral_name?: string;
  status: string;
  proposed_new_start?: string;
  proposed_new_end?: string;
  adviser_response_note?: string;
  created_at: string;
};

const DEEP  = '#0D2C1A';
const GOLD  = '#C9A96E';
const MINT  = '#34D399';
const CARD: React.CSSProperties = {
  background: 'rgba(13,44,26,0.06)',
  border: '1px solid rgba(13,44,26,0.1)',
  borderRadius: 16,
  padding: '20px',
};
const INPUT_S: React.CSSProperties = {
  width: '100%', padding: '10px 14px', borderRadius: 10, fontSize: 14,
  background: 'rgba(13,44,26,0.06)', border: '1px solid rgba(13,44,26,0.15)',
  color: DEEP, outline: 'none',
};
const BTN_MINT: React.CSSProperties = {
  background: `linear-gradient(135deg,${MINT},#059669)`,
  color: '#fff', borderRadius: 10, padding: '10px 20px',
  fontWeight: 700, fontSize: 14, border: 'none', cursor: 'pointer',
};

function addMinutes(isoStr: string, mins: number): string {
  return new Date(new Date(isoStr).getTime() + mins * 60000).toISOString();
}

function parseTimeToday(dateStr: string, timeStr: string): Date {
  const [h, m] = timeStr.split(':').map(Number);
  const d = new Date(dateStr + 'T00:00:00');
  d.setHours(h, m, 0, 0);
  return d;
}

function fmtTime(iso: string) {
  return new Date(iso).toLocaleTimeString('en-ZA', { hour: '2-digit', minute: '2-digit', hour12: false });
}
function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-ZA', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

function generateSlots(avail: AdvailDay, bookedSlots: { start: string; end: string }[], dateStr: string): Slot[] {
  const slots: Slot[] = [];
  const now   = new Date();
  const start = parseTimeToday(dateStr, avail.start_time);
  const end   = parseTimeToday(dateStr, avail.end_time);
  const dur   = avail.slot_duration_minutes;
  const buf   = avail.buffer_minutes;
  let cursor  = new Date(start);

  while (cursor.getTime() + dur * 60000 <= end.getTime()) {
    const slotStart = new Date(cursor);
    const slotEnd   = new Date(cursor.getTime() + dur * 60000);
    const isoStart  = slotStart.toISOString();
    const isoEnd    = slotEnd.toISOString();

    const isPast = slotStart <= now;
    const overlaps = bookedSlots.some(b =>
      new Date(b.start) < slotEnd && new Date(b.end) > slotStart
    );

    if (!isPast && !overlaps) {
      slots.push({
        start: isoStart, end: isoEnd,
        label: `${fmtTime(isoStart)} – ${fmtTime(isoEnd)}`,
      });
    }
    cursor = new Date(cursor.getTime() + (dur + buf) * 60000);
  }
  return slots;
}

const TYPE_OPTS = [
  { value: 'CONSULTATION', label: 'Initial Consultation' },
  { value: 'REVIEW',       label: 'Policy Review' },
];

export default function Book() {
  const { user, saId } = useCurrentClient();
  const [tab, setTab]                     = useState<'book' | 'referral' | 'upcoming'>('book');
  const [adviserId, setAdviserId]         = useState<string>('');
  const [clientName, setClientName]       = useState<string>('');
  const [clientSaId, setClientSaId]       = useState<string>('');
  const [availability, setAvailability]   = useState<AdvailDay[]>([]);
  const [selectedDate, setSelectedDate]   = useState<string>('');
  const [slots, setSlots]                 = useState<Slot[]>([]);
  const [slotsLoading, setSlotsLoading]   = useState(false);
  const [selectedSlot, setSelectedSlot]   = useState<Slot | null>(null);
  const [apptType, setApptType]           = useState('CONSULTATION');
  const [message, setMessage]             = useState('');
  const [myAppointments, setMyAppointments] = useState<MyAppointment[]>([]);
  const [myRequests, setMyRequests]       = useState<MyRequest[]>([]);
  const [submitted, setSubmitted]         = useState(false);
  const [saving, setSaving]               = useState(false);

  // Referral form
  const [refName, setRefName]             = useState('');
  const [refPhone, setRefPhone]           = useState('');
  const [refRelationship, setRefRelationship] = useState('');
  const [refDate, setRefDate]             = useState('');
  const [refSlots, setRefSlots]           = useState<Slot[]>([]);
  const [refSlot, setRefSlot]             = useState<Slot | null>(null);
  const [refSubmitted, setRefSubmitted]   = useState(false);

  // Min bookable date (today)
  const minDate = new Date().toISOString().slice(0, 10);

  useEffect(() => {
    if (!user) return;
    setClientName(user.user_metadata?.full_name || user.email || 'Client');
    setClientSaId(saId || '');
    loadAdviser(saId || '', user.id);
  }, [user, saId]);

  async function loadAdviser(saId: string, userId: string) {
    // Find the adviser linked to this client via fna_records
    const { data: fna } = await supabase.from('fna_records')
      .select('adviser_id')
      .eq('client_sa_id', saId)
      .neq('status', 'EXPORTED')
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    const advId = fna?.adviser_id;
    if (!advId) return;
    setAdviserId(advId);

    const { data: avail } = await supabase.from('adviser_availability')
      .select('*').eq('adviser_id', advId).eq('active', true).order('day_of_week');
    setAvailability((avail as AdvailDay[]) || []);

    // Load existing appointments & requests for this client
    const { data: appts } = await supabase.from('adviser_appointments')
      .select('id,client_name,appointment_type,start_at,end_at,status,is_referral,referral_name,referral_relationship')
      .eq('adviser_id', advId)
      .eq('client_sa_id', saId)
      .gte('start_at', new Date().toISOString())
      .order('start_at');
    setMyAppointments((appts as MyAppointment[]) || []);

    const { data: reqs } = await supabase.from('appointment_requests')
      .select('id,appointment_type,requested_start,requested_end,is_referral,referral_name,status,proposed_new_start,proposed_new_end,adviser_response_note,created_at')
      .eq('adviser_id', advId)
      .eq('requester_sa_id', saId)
      .order('created_at', { ascending: false })
      .limit(10);
    setMyRequests((reqs as MyRequest[]) || []);
  }

  async function loadSlots(dateStr: string, forRef = false) {
    if (!adviserId || !dateStr) return;
    const setter = forRef ? setRefSlots : setSlots;
    setter([]);
    if (!forRef) setSelectedSlot(null);
    else setRefSlot(null);
    setSlotsLoading(true);

    const d = new Date(dateStr);
    const dow = d.getDay();
    const dayAvail = availability.find(a => a.day_of_week === dow);
    if (!dayAvail) { setSlotsLoading(false); return; }

    // Fetch already-booked slots for this day
    const { data: booked } = await supabase.from('adviser_appointments')
      .select('start_at,end_at')
      .eq('adviser_id', adviserId)
      .gte('start_at', dateStr + 'T00:00:00')
      .lt('start_at',  dateStr + 'T23:59:59')
      .neq('status', 'CANCELLED');

    const bookedMapped = ((booked as { start_at: string; end_at: string }[]) || []).map(b => ({ start: b.start_at, end: b.end_at }));
    const freeSlots = generateSlots(dayAvail, bookedMapped, dateStr);
    setter(freeSlots);
    setSlotsLoading(false);
  }

  useEffect(() => { if (selectedDate) loadSlots(selectedDate, false); }, [selectedDate, availability]);
  useEffect(() => { if (refDate) loadSlots(refDate, true); }, [refDate, availability]);

  async function submitBooking(isReferral: boolean) {
    if (!adviserId || !selectedSlot) return;
    setSaving(true);
    await supabase.from('appointment_requests').insert({
      adviser_id: adviserId,
      requester_type: 'CLIENT',
      requester_name: clientName,
      requester_sa_id: clientSaId,
      appointment_type: apptType,
      requested_start: selectedSlot.start,
      requested_end: selectedSlot.end,
      is_referral: isReferral,
      referral_name: isReferral ? refName : null,
      referral_phone: isReferral ? refPhone : null,
      referral_relationship: isReferral ? refRelationship : null,
      message: message || null,
      status: 'PENDING',
    });
    setSaving(false);
    setSubmitted(true);
  }

  async function submitReferral() {
    if (!adviserId || !refSlot || !refName || !refPhone) return;
    setSaving(true);
    await supabase.from('appointment_requests').insert({
      adviser_id: adviserId,
      requester_type: 'CLIENT',
      requester_name: clientName,
      requester_sa_id: clientSaId,
      appointment_type: 'REFERRAL',
      requested_start: refSlot.start,
      requested_end: refSlot.end,
      is_referral: true,
      referral_name: refName,
      referral_phone: refPhone,
      referral_relationship: refRelationship,
      status: 'PENDING',
    });
    setSaving(false);
    setRefSubmitted(true);
  }

  const STATUS_BADGE: Record<string, { bg: string; color: string; label: string }> = {
    PENDING:      { bg: 'rgba(251,191,36,0.12)', color: '#FBBF24', label: 'Pending adviser review' },
    ACCEPTED:     { bg: 'rgba(52,211,153,0.12)',  color: MINT,      label: 'Confirmed ✓' },
    DECLINED:     { bg: 'rgba(239,68,68,0.10)',   color: '#F87171', label: 'Declined' },
    RESCHEDULED:  { bg: 'rgba(96,165,250,0.10)',  color: '#60A5FA', label: 'New slot proposed' },
  };

  const hasAdviser = !!adviserId;

  return (
    <div className="p-5 max-w-xl mx-auto">
      <h1 className="text-xl font-bold mb-1" style={{ color: DEEP }}>Book a Consultation</h1>
      <p className="text-sm mb-6" style={{ color: 'rgba(13,44,26,0.5)' }}>
        Book time with your adviser or refer a friend or family member.
      </p>

      {!hasAdviser && (
        <div className="px-4 py-4 rounded-2xl mb-6 text-sm" style={{ background: 'rgba(201,169,110,0.10)', border: '1px solid rgba(201,169,110,0.2)', color: GOLD }}>
          ℹ️ Your adviser link will appear here once your FNA has been started. Contact your adviser to get started.
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-1 mb-6">
        {([
          ['book',     'My Booking'],
          ['referral', 'Refer Someone'],
          ['upcoming', 'Upcoming'],
        ] as const).map(([t, l]) => (
          <button key={t} onClick={() => setTab(t)}
            className="flex-1 py-2 rounded-xl text-sm font-semibold transition-all"
            style={tab === t
              ? { background: MINT, color: '#fff' }
              : { background: 'rgba(13,44,26,0.06)', color: 'rgba(13,44,26,0.5)', border: '1px solid rgba(13,44,26,0.1)' }}>
            {l}
          </button>
        ))}
      </div>

      {/* ── MY BOOKING ── */}
      {tab === 'book' && (
        submitted ? (
          <div style={{ ...CARD, textAlign: 'center', padding: 32 }}>
            <div className="text-4xl mb-3">✅</div>
            <h3 className="text-base font-bold mb-1" style={{ color: DEEP }}>Request Sent!</h3>
            <p className="text-sm mb-4" style={{ color: 'rgba(13,44,26,0.5)' }}>
              Your adviser will confirm your slot for {selectedSlot ? fmtDate(selectedSlot.start) : ''} at {selectedSlot ? fmtTime(selectedSlot.start) : ''}.
              You'll be notified once accepted.
            </p>
            <button
              onClick={() => { setSubmitted(false); setSelectedSlot(null); setSelectedDate(''); setMessage(''); }}
              style={BTN_MINT}>
              Book Another
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div style={CARD}>
              <label className="text-xs font-semibold mb-2 block" style={{ color: 'rgba(13,44,26,0.5)' }}>
                Appointment type
              </label>
              <select value={apptType} onChange={e => setApptType(e.target.value)} style={INPUT_S} disabled={!hasAdviser}>
                {TYPE_OPTS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>

            <div style={CARD}>
              <label className="text-xs font-semibold mb-2 block" style={{ color: 'rgba(13,44,26,0.5)' }}>
                Pick a date
              </label>
              <input type="date" min={minDate}
                value={selectedDate} onChange={e => setSelectedDate(e.target.value)}
                style={INPUT_S} disabled={!hasAdviser} />
            </div>

            {selectedDate && (
              <div style={CARD}>
                <label className="text-xs font-semibold mb-3 block" style={{ color: 'rgba(13,44,26,0.5)' }}>
                  Available slots — {new Date(selectedDate + 'T12:00:00').toLocaleDateString('en-ZA', { weekday: 'long', day: 'numeric', month: 'long' })}
                </label>
                {slotsLoading ? (
                  <div className="flex items-center justify-center py-6">
                    <div className="w-5 h-5 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
                  </div>
                ) : slots.length === 0 ? (
                  <p className="text-sm text-center py-4" style={{ color: 'rgba(13,44,26,0.35)' }}>
                    No available slots on this day. Try another date.
                  </p>
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    {slots.map(s => (
                      <button key={s.start} onClick={() => setSelectedSlot(s)}
                        className="py-2.5 rounded-xl text-sm font-semibold transition-all"
                        style={selectedSlot?.start === s.start
                          ? { background: MINT, color: '#fff' }
                          : { background: 'rgba(13,44,26,0.06)', color: DEEP, border: '1px solid rgba(13,44,26,0.12)' }}>
                        {fmtTime(s.start)}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {selectedSlot && (
              <div style={CARD}>
                <label className="text-xs font-semibold mb-2 block" style={{ color: 'rgba(13,44,26,0.5)' }}>
                  Message to adviser (optional)
                </label>
                <textarea value={message} onChange={e => setMessage(e.target.value)}
                  placeholder="What would you like to discuss?"
                  rows={3} style={{ ...INPUT_S, resize: 'none' }} />
                <button onClick={() => submitBooking(false)}
                  disabled={saving}
                  className="w-full mt-3 py-3 rounded-xl font-bold text-base disabled:opacity-40"
                  style={BTN_MINT}>
                  {saving ? 'Sending request…' : `Request ${fmtDate(selectedSlot.start)} at ${fmtTime(selectedSlot.start)}`}
                </button>
                <p className="text-[11px] mt-2 text-center" style={{ color: 'rgba(13,44,26,0.35)' }}>
                  Your adviser will confirm this slot. You'll be notified once accepted.
                </p>
              </div>
            )}
          </div>
        )
      )}

      {/* ── REFER SOMEONE ── */}
      {tab === 'referral' && (
        refSubmitted ? (
          <div style={{ ...CARD, textAlign: 'center', padding: 32 }}>
            <div className="text-4xl mb-3">🤝</div>
            <h3 className="text-base font-bold mb-1" style={{ color: DEEP }}>Referral Sent!</h3>
            <p className="text-sm mb-4" style={{ color: 'rgba(13,44,26,0.5)' }}>
              We'll reach out to {refName} to confirm their appointment. Thank you for the referral!
            </p>
            <button
              onClick={() => { setRefSubmitted(false); setRefName(''); setRefPhone(''); setRefRelationship(''); setRefDate(''); setRefSlot(null); }}
              style={BTN_MINT}>
              Refer Another Person
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div style={{ ...CARD, background: 'rgba(201,169,110,0.06)', border: '1px solid rgba(201,169,110,0.2)' }}>
              <p className="text-sm font-medium mb-1" style={{ color: GOLD }}>Priority Referral Booking</p>
              <p className="text-xs" style={{ color: 'rgba(13,44,26,0.5)' }}>
                Book your adviser's time for a friend, family member, or colleague. Referral slots are prioritised.
                Your friend does not need to be a Partridg3 client yet.
              </p>
            </div>

            <div style={CARD}>
              <label className="text-xs font-semibold mb-2 block" style={{ color: 'rgba(13,44,26,0.5)' }}>Their full name *</label>
              <input value={refName} onChange={e => setRefName(e.target.value)}
                placeholder="e.g. Sipho Dlamini" style={INPUT_S} disabled={!hasAdviser} />
            </div>
            <div style={CARD}>
              <label className="text-xs font-semibold mb-2 block" style={{ color: 'rgba(13,44,26,0.5)' }}>Their phone number *</label>
              <input value={refPhone} onChange={e => setRefPhone(e.target.value)}
                placeholder="+27…" type="tel" style={INPUT_S} disabled={!hasAdviser} />
            </div>
            <div style={CARD}>
              <label className="text-xs font-semibold mb-2 block" style={{ color: 'rgba(13,44,26,0.5)' }}>Relationship to you</label>
              <select value={refRelationship} onChange={e => setRefRelationship(e.target.value)} style={INPUT_S} disabled={!hasAdviser}>
                <option value="">Select relationship</option>
                <option>Spouse / Partner</option>
                <option>Parent</option>
                <option>Child (adult)</option>
                <option>Sibling</option>
                <option>Friend</option>
                <option>Colleague</option>
                <option>Other family</option>
                <option>Business partner</option>
              </select>
            </div>

            <div style={CARD}>
              <label className="text-xs font-semibold mb-2 block" style={{ color: 'rgba(13,44,26,0.5)' }}>Pick a date</label>
              <input type="date" min={minDate} value={refDate} onChange={e => setRefDate(e.target.value)}
                style={INPUT_S} disabled={!hasAdviser} />
            </div>

            {refDate && (
              <div style={CARD}>
                <label className="text-xs font-semibold mb-3 block" style={{ color: 'rgba(13,44,26,0.5)' }}>
                  Available slots — {new Date(refDate + 'T12:00:00').toLocaleDateString('en-ZA', { weekday: 'long', day: 'numeric', month: 'long' })}
                </label>
                {slotsLoading ? (
                  <div className="flex items-center justify-center py-6">
                    <div className="w-5 h-5 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
                  </div>
                ) : refSlots.length === 0 ? (
                  <p className="text-sm text-center py-4" style={{ color: 'rgba(13,44,26,0.35)' }}>No available slots. Try another date.</p>
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    {refSlots.map(s => (
                      <button key={s.start} onClick={() => setRefSlot(s)}
                        className="py-2.5 rounded-xl text-sm font-semibold transition-all"
                        style={refSlot?.start === s.start
                          ? { background: GOLD, color: '#fff' }
                          : { background: 'rgba(13,44,26,0.06)', color: DEEP, border: '1px solid rgba(13,44,26,0.12)' }}>
                        {fmtTime(s.start)}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {refSlot && refName && refPhone && (
              <button onClick={submitReferral} disabled={saving}
                className="w-full py-3 rounded-xl font-bold text-base disabled:opacity-40"
                style={{ ...BTN_MINT, background: `linear-gradient(135deg,${GOLD},#b8943d)` }}>
                {saving ? 'Sending…' : `Book ${refName} for ${fmtTime(refSlot.start)}`}
              </button>
            )}
          </div>
        )
      )}

      {/* ── UPCOMING ── */}
      {tab === 'upcoming' && (
        <div className="space-y-3">
          {/* Active requests */}
          {myRequests.filter(r => r.status === 'PENDING' || r.status === 'RESCHEDULED').map(r => {
            const meta = STATUS_BADGE[r.status];
            return (
              <div key={r.id} style={{ ...CARD, borderLeft: `3px solid ${r.status === 'RESCHEDULED' ? '#60A5FA' : '#FBBF24'}` }}>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-sm font-semibold" style={{ color: DEEP }}>
                    {r.is_referral ? `Referral: ${r.referral_name}` : 'My Booking'}
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                    style={{ background: meta.bg, color: meta.color }}>
                    {meta.label}
                  </span>
                </div>
                <div className="text-xs" style={{ color: 'rgba(13,44,26,0.5)' }}>
                  Requested: {fmtDate(r.requested_start)} at {fmtTime(r.requested_start)}
                </div>
                {r.status === 'RESCHEDULED' && r.proposed_new_start && (
                  <div className="mt-2 px-3 py-2 rounded-lg text-xs" style={{ background: 'rgba(96,165,250,0.08)', border: '1px solid rgba(96,165,250,0.2)', color: '#60A5FA' }}>
                    📅 Adviser proposes: {fmtDate(r.proposed_new_start)} at {fmtTime(r.proposed_new_start)}<br />
                    {r.adviser_response_note && <span className="text-[11px] opacity-70">"{r.adviser_response_note}"</span>}
                  </div>
                )}
              </div>
            );
          })}

          {/* Confirmed appointments */}
          {myAppointments.filter(a => a.status === 'CONFIRMED').map(a => (
            <div key={a.id} style={{ ...CARD, borderLeft: `3px solid ${MINT}` }}>
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm font-semibold" style={{ color: DEEP }}>
                  {a.is_referral ? `Referral: ${a.referral_name}` : a.client_name}
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                  style={{ background: 'rgba(52,211,153,0.12)', color: MINT }}>
                  Confirmed ✓
                </span>
              </div>
              <div className="text-xs" style={{ color: 'rgba(13,44,26,0.5)' }}>
                {fmtDate(a.start_at)} · {fmtTime(a.start_at)} – {fmtTime(a.end_at)}
              </div>
            </div>
          ))}

          {myAppointments.length === 0 && myRequests.length === 0 && (
            <div className="text-center py-16" style={{ color: 'rgba(13,44,26,0.3)' }}>
              <div className="text-4xl mb-3">📅</div>
              <p className="text-sm">No upcoming appointments yet.</p>
              <button onClick={() => setTab('book')} className="mt-4 px-5 py-2 rounded-xl text-sm font-semibold" style={BTN_MINT}>
                Book Now
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
