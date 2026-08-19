export default function WhatsAppGuide() {
  const STEPS = [
    {
      n: '1', icon: '📱',
      title: 'Save the number',
      body: 'Save the Partridg3 WhatsApp number to your contacts: your adviser will send this to you directly.',
    },
    {
      n: '2', icon: '💬',
      title: 'Send a message',
      body: 'Open WhatsApp and send "Hello" to the saved number. This activates your connection to the system.',
    },
    {
      n: '3', icon: '✅',
      title: 'Confirm your identity',
      body: 'The system will ask for your SA ID number to verify you. Reply with your 13-digit SA ID.',
    },
    {
      n: '4', icon: '🔔',
      title: 'You\'re connected',
      body: 'You\'ll receive updates, verification requests, and reminders through this channel. Always reply promptly — time-sensitive actions (like confirming your banking details) are sent here first.',
    },
  ];

  const WHAT_TO_EXPECT = [
    { icon: '🔍', text: 'Verification requests — confirming your details captured by your adviser' },
    { icon: '📄', text: 'Document requests — when we need something from you' },
    { icon: '📬', text: 'Recommendation summaries — your adviser\'s recommendation for your review' },
    { icon: '🎯', text: 'Solution selection — choose your preferred product directly in chat' },
    { icon: '💳', text: 'Banking confirmation — verify your debit order details before they go live' },
    { icon: '🛡️', text: 'Policy updates — when your policy is issued, loaded, or active' },
    { icon: '🔄', text: 'Review reminders — when your annual review is due' },
  ];

  return (
    <div className="px-4 pt-6 pb-4 max-w-lg mx-auto">
      <div className="mb-6">
        <h1 className="text-xl font-bold text-[#1A2E26]">WhatsApp Channel</h1>
        <p className="text-gray-400 text-sm mt-1">
          Your WhatsApp is your primary communication line with Partridg3. Key decisions will be requested here.
        </p>
      </div>

      {/* Steps */}
      <div className="bg-white border border-gray-100 rounded-2xl p-5 mb-5">
        <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-4">How to connect</div>
        <div className="space-y-5">
          {STEPS.map(s => (
            <div key={s.n} className="flex gap-4">
              <div className="w-8 h-8 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] flex items-center justify-center text-[#059669] font-bold text-sm flex-shrink-0">
                {s.n}
              </div>
              <div>
                <div className="text-[#1A2E26] font-semibold text-sm flex items-center gap-1.5">
                  <span>{s.icon}</span> {s.title}
                </div>
                <div className="text-gray-400 text-xs mt-1 leading-relaxed">{s.body}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* What to expect */}
      <div className="bg-white border border-gray-100 rounded-2xl p-5 mb-5">
        <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-4">What you'll receive</div>
        <div className="space-y-3">
          {WHAT_TO_EXPECT.map((item, i) => (
            <div key={i} className="flex items-start gap-3">
              <span className="text-base flex-shrink-0">{item.icon}</span>
              <span className="text-gray-500 text-xs leading-relaxed">{item.text}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Important note */}
      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 mb-4">
        <div className="text-amber-800 font-semibold text-sm mb-1">Important</div>
        <div className="text-amber-700 text-xs leading-relaxed">
          When you receive a verification request — especially for banking details or policy terms —
          please read carefully before replying CONFIRM. Your reply is timestamped and treated as
          your formal agreement. If anything looks incorrect, reply DISPUTE and your adviser will
          contact you immediately.
        </div>
      </div>

      {/* Already connected */}
      <div className="bg-[#ECFDF5] border border-[#A7F3D0] rounded-2xl p-4">
        <div className="text-[#065F46] font-semibold text-sm mb-1">Already connected?</div>
        <div className="text-[#059669] text-xs leading-relaxed">
          If you're already receiving messages from Partridg3 on WhatsApp, you're all set.
          This portal and your WhatsApp channel are linked — actions on either side are reflected in both.
        </div>
      </div>
    </div>
  );
}
