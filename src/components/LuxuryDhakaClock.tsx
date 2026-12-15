import type { AppLanguage } from '../i18n/translations';

interface LuxuryDhakaClockProps {
  now: Date;
  lang: AppLanguage;
}

const twoDigits = (value: number) => String(value).padStart(2, '0');

/**
 * Original AEC luxury-watch-inspired clock. Uses Bangladesh time regardless
 * of the viewer's device timezone and intentionally carries no third-party
 * watch branding or logos.
 */
export function LuxuryDhakaClock({ now, lang }: LuxuryDhakaClockProps) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dhaka',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value || 0);
  const hour = value('hour');
  const minute = value('minute');
  const second = value('second');
  const hourAngle = ((hour % 12) + minute / 60) * 30;
  const minuteAngle = (minute + second / 60) * 6;
  const secondAngle = second * 6;
  const dayOfMonth = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dhaka', day: '2-digit' }).format(now));
  const dateLabel = new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-GB', {
    timeZone: 'Asia/Dhaka',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(now);
  const digitalTime = new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-GB', {
    timeZone: 'Asia/Dhaka',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h12',
  }).format(now);

  return (
    <section className="aec-luxury-clock relative z-10 mx-auto flex w-full max-w-[250px] flex-col items-center rounded-2xl px-4 py-3 text-center">
      <div className="aec-watch-bezel" role="img" aria-label={lang === 'bn' ? `বাংলাদেশের সময় ${digitalTime}` : `Bangladesh local time ${digitalTime}`}>
        <svg className="aec-watch-face" viewBox="0 0 220 220" aria-hidden="true">
          <defs>
            <radialGradient id="aec-watch-dial" cx="42%" cy="32%" r="75%">
              <stop offset="0%" stopColor="#26354b" />
              <stop offset="58%" stopColor="#101a2a" />
              <stop offset="100%" stopColor="#050a12" />
            </radialGradient>
            <linearGradient id="aec-watch-gold" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fff1b0" />
              <stop offset="28%" stopColor="#d9ad55" />
              <stop offset="58%" stopColor="#fff0b1" />
              <stop offset="100%" stopColor="#9b6825" />
            </linearGradient>
            <linearGradient id="aec-watch-steel" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fff7d5" />
              <stop offset="50%" stopColor="#b78a43" />
              <stop offset="100%" stopColor="#6d4b21" />
            </linearGradient>
            <filter id="aec-watch-shadow" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="2.2" />
            </filter>
          </defs>
          <circle cx="110" cy="110" r="108" fill="#05080e" />
          <circle cx="110" cy="110" r="104" fill="url(#aec-watch-gold)" />
          <circle cx="110" cy="110" r="98" fill="#111722" stroke="#f8df9b" strokeWidth="1.2" />
          <circle cx="110" cy="110" r="91" fill="url(#aec-watch-dial)" stroke="#6e552e" strokeWidth="1" />
          <circle cx="110" cy="110" r="84" fill="none" stroke="#d5b16b" strokeOpacity=".22" strokeWidth=".7" />
          {Array.from({ length: 60 }, (_, index) => {
            const major = index % 5 === 0;
            return (
              <line
                key={index}
                x1="110"
                y1={major ? 25 : 29}
                x2="110"
                y2={major ? 35 : 32}
                transform={`rotate(${index * 6} 110 110)`}
                stroke={major ? '#f2d58e' : '#b9a47d'}
                strokeWidth={major ? 2.1 : 0.75}
                strokeLinecap="round"
                opacity={major ? 1 : 0.62}
              />
            );
          })}
          {[12, 1, 2, 4, 5, 6, 7, 8, 10, 11].map((number) => {
            const angle = (number * 30 - 90) * Math.PI / 180;
            const x = 110 + Math.cos(angle) * 69;
            const y = 110 + Math.sin(angle) * 69;
            return <text key={number} x={x} y={y + 3.5} textAnchor="middle" className="aec-watch-numeral">{number}</text>;
          })}
          <text x="110" y="68" textAnchor="middle" className="aec-watch-brand">A E C</text>
          <text x="110" y="78" textAnchor="middle" className="aec-watch-caption">DHAKA • BANGLADESH</text>
          <rect x="143" y="101" width="24" height="17" rx="3" fill="#e9d7a9" stroke="#9b783d" strokeWidth="1" />
          <text x="155" y="113" textAnchor="middle" className="aec-watch-date">{twoDigits(dayOfMonth)}</text>
          <g transform={`rotate(${hourAngle} 110 110)`}>
            <path d="M110 113 L105.5 108 L108 69 Q110 63 112 69 L114.5 108 Z" fill="#000" opacity=".5" filter="url(#aec-watch-shadow)" />
            <path d="M110 110 L104.8 105 L108.1 68 Q110 63 111.9 68 L115.2 105 Z" fill="url(#aec-watch-gold)" stroke="#f8e7b4" strokeWidth=".65" />
          </g>
          <g transform={`rotate(${minuteAngle} 110 110)`}>
            <path d="M110 112 L107.2 108 L108.7 43 Q110 38 111.3 43 L112.8 108 Z" fill="url(#aec-watch-steel)" stroke="#fff0bc" strokeWidth=".55" />
          </g>
          <g transform={`rotate(${secondAngle} 110 110)`} className="aec-watch-second-hand">
            <path d="M110 126 L108.8 111 L110 48 L111.2 111 Z" fill="#e8b95e" />
            <circle cx="110" cy="130" r="3.2" fill="#d8ad59" />
          </g>
          <circle cx="110" cy="110" r="7" fill="url(#aec-watch-gold)" stroke="#fff0bd" strokeWidth="1" />
          <circle cx="110" cy="110" r="2.1" fill="#202b3a" />
          <path d="M44 53 Q75 18 120 18" fill="none" stroke="#fff" strokeOpacity=".13" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </div>
      <p className="mt-2 text-[10px] font-bold tracking-wide text-amber-100"><span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-amber-300 shadow-[0_0_8px_rgba(252,211,77,.9)]" />{dateLabel}</p>
      <p className="mt-1 font-mono text-lg font-bold tabular-nums tracking-[.12em] text-white sm:text-xl">{digitalTime}</p>
      <p className="mt-0.5 text-[9px] font-semibold uppercase tracking-[.2em] text-amber-200/75">Bangladesh Standard Time · UTC+6</p>
    </section>
  );
}
