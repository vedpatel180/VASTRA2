import { useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import type { PageRoute } from '../types';

export function InfoPagesView({
  route,
  onNavigate,
}: {
  route: PageRoute;
  onNavigate: (r: PageRoute) => void;
}) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [status, setStatus] = useState('');

  if (route === 'about') {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 sm:px-8">
        <p className="text-xs text-[#C7A683]">Our House</p>
        <h1 className="font-display mt-2 text-5xl font-normal text-[#F5F2EC]">VASTRA Atelier</h1>
        <p className="mt-6 text-[16px] leading-relaxed text-[#A49E95]">
          Founded on a belief in architectural clarity and lasting textiles, VASTRA produces disciplined seasonal editions anchored in neutral tones—alabaster ivory, stone taupe, espresso charcoal, champagne, and muted olive.
        </p>
        <p className="mt-4 text-[16px] leading-relaxed text-[#A49E95]">
          Every silhouette is refined for proportion, internal finish, and natural movement across seasons rather than fleeting trend cycles.
        </p>
      </div>
    );
  }

  if (route === 'contact') {
    const submit = async (e: FormEvent) => {
      e.preventDefault();
      setStatus('');
      try {
        const res = await api.submitSupport({ name, email, subject, message });
        setStatus(`Inquiry received (Ref: ${res.id}). Our client team will respond shortly.`);
        setName('');
        setEmail('');
        setSubject('');
        setMessage('');
      } catch (err) {
        setStatus(err instanceof Error ? err.message : 'Unable to send message.');
      }
    };
    const fieldClass =
      'h-11 w-full border border-[#262421] bg-[#141413] px-3 text-sm text-[#F5F2EC] placeholder:text-[#8C857A] focus:border-[#C7A683] focus:outline-none';
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 sm:px-8">
        <p className="text-xs text-[#C7A683]">Client Services</p>
        <h1 className="font-display mt-2 text-4xl font-normal text-[#F5F2EC]">Contact us</h1>
        <p className="mt-2 text-sm text-[#A49E95]">
          Questions about sizing, orders, or garment care? Send a message directly to our support desk. (Business address and phone placeholders await owner approval.)
        </p>
        <form onSubmit={submit} className="mt-8 space-y-4">
          <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" className={fieldClass} />
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email address" className={fieldClass} />
          <input required value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject" className={fieldClass} />
          <textarea required rows={4} minLength={10} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="How can we assist you?" className="w-full border border-[#262421] bg-[#141413] p-3 text-sm text-[#F5F2EC] placeholder:text-[#8C857A] focus:border-[#C7A683] focus:outline-none" />
          <button type="submit" className="h-11 bg-[#F5F2EC] px-8 text-xs font-medium tracking-[0.08em] text-[#0C0C0B]">
            Send inquiry
          </button>
          {status && <p className="text-xs text-[#C7A683]">{status}</p>}
        </form>
      </div>
    );
  }

  if (route === 'size-guide') {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-8">
        <p className="text-xs text-[#C7A683]">Fit Reference</p>
        <h1 className="font-display mt-2 text-4xl font-normal text-[#F5F2EC]">Size guide</h1>
        <p className="mt-2 text-sm text-[#A49E95]">Body measurements in centimeters (approximate studio reference).</p>
        <div className="mt-8 overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm tabular-nums">
            <thead>
              <tr className="border-b border-[#C7A683]/60 text-xs text-[#A49E95]">
                <th className="py-3 font-medium">Size</th>
                <th className="py-3 font-medium">Chest (cm)</th>
                <th className="py-3 font-medium">Waist (cm)</th>
                <th className="py-3 font-medium">Hip (cm)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#262421] text-[#F5F2EC]">
              <tr><td className="py-3 font-medium">XS</td><td>80–84</td><td>62–66</td><td>88–92</td></tr>
              <tr><td className="py-3 font-medium">S</td><td>85–89</td><td>67–71</td><td>93–97</td></tr>
              <tr><td className="py-3 font-medium">M</td><td>90–95</td><td>72–77</td><td>98–103</td></tr>
              <tr><td className="py-3 font-medium">L</td><td>96–102</td><td>78–84</td><td>104–110</td></tr>
              <tr><td className="py-3 font-medium">XL</td><td>103–109</td><td>85–91</td><td>111–117</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (route === 'faqs') {
    const items = [
      { q: 'Are payments live?', a: 'This environment runs in Sandbox / Test Mode. No real cards or bank accounts are charged.' },
      { q: 'How are order confirmation emails sent?', a: 'Configure SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, and SMTP_FROM in environment secrets to send live order confirmation emails to the registered email ID on every purchase.' },
      { q: 'How is Supabase connected?', a: 'Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in environment secrets and apply supabase/migrations/0001_vastra_schema.sql.' },
      { q: 'How do returns work?', a: 'Draft policy: unworn garments with original tags may be requested for return within 30 days via Track Order. Final legal terms await owner approval.' },
    ];
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-8">
        <p className="text-xs text-[#C7A683]">Client Services</p>
        <h1 className="font-display mt-2 text-4xl font-normal text-[#F5F2EC]">Frequently asked questions</h1>
        <dl className="mt-8 divide-y divide-[#262421] border-y border-[#262421]">
          {items.map((item) => (
            <div key={item.q} className="py-5">
              <dt className="text-sm font-medium text-[#F5F2EC]">{item.q}</dt>
              <dd className="mt-2 text-sm leading-relaxed text-[#A49E95]">{item.a}</dd>
            </div>
          ))}
        </dl>
      </div>
    );
  }

  if (['shipping-policy', 'returns-policy', 'privacy-policy', 'terms'].includes(route)) {
    const titles: Record<string, string> = {
      'shipping-policy': 'Shipping policy (Draft)',
      'returns-policy': 'Returns & refund policy (Draft)',
      'privacy-policy': 'Privacy policy (Draft)',
      terms: 'Terms & conditions (Draft)',
    };
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-8">
        <p className="text-xs text-[#C7A683]">Draft content — requires business owner review before launch</p>
        <h1 className="font-display mt-2 text-4xl font-normal text-[#F5F2EC]">{titles[route]}</h1>
        <p className="mt-6 text-sm leading-relaxed text-[#A49E95]">
          This template page is provided as a structural placeholder so VASTRA navigation remains complete. Replace with counsel-reviewed shipping timeframes, return windows, privacy disclosures, and governing law terms prior to live production launch.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <p className="font-mono text-xs text-[#A49E95]">404</p>
      <h1 className="font-display mt-2 text-4xl font-normal text-[#F5F2EC]">Page not found</h1>
      <p className="mt-3 text-sm text-[#A49E95]">The page you requested does not exist.</p>
      <button
        type="button"
        onClick={() => onNavigate('home')}
        className="mt-8 bg-[#F5F2EC] px-8 py-3 text-xs font-medium tracking-[0.08em] text-[#0C0C0B]"
      >
        Return home
      </button>
    </div>
  );
}

