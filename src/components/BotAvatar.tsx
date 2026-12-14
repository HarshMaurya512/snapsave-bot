import React from 'react';

interface BotAvatarProps {
  mood?: 'idle' | 'alert' | 'saved' | 'paused';
  size?: number;
}

export const BotAvatar: React.FC<BotAvatarProps> = ({ mood = 'idle', size = 34 }) => {
  const isPaused = mood === 'paused';
  const isSaved = mood === 'saved';

  const bgGradient = isSaved
    ? 'from-emerald-500 to-teal-400'
    : isPaused
      ? 'from-slate-500 to-slate-600'
      : 'from-blue-600 to-cyan-400';

  return (
    <div
      style={{ width: size, height: size }}
      className={`relative flex items-center justify-center rounded-xl bg-gradient-to-br ${bgGradient} shadow-md shadow-cyan-500/20 shrink-0 ${
        mood === 'alert' ? 'animate-bot-bob' : ''
      }`}
    >
      <svg
        viewBox="0 0 36 36"
        className="w-4/5 h-4/5"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Antenna */}
        <line x1="18" y1="5" x2="18" y2="9" stroke="white" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="18" cy="4.2" r="2" fill="white" />
        {/* Head */}
        <rect x="6" y="9" width="24" height="19" rx="7" fill="white" />
        {/* Visor */}
        <rect x="9" y="12.5" width="18" height="11" rx="4.2" fill="#0f172a" />
        {isSaved ? (
          <>
            <path
              d="M12.5 18L14.5 16.5L16.5 18"
              stroke="#34d399"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M19.5 18L21.5 16.5L23.5 18"
              stroke="#34d399"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        ) : (
          <>
            <rect
              x="12.5"
              y="15.2"
              width="3.2"
              height={isPaused ? '1.8' : '5.2'}
              rx="1.6"
              fill={isPaused ? '#fbbf24' : '#38bdf8'}
            />
            <rect
              x="20.3"
              y="15.2"
              width="3.2"
              height={isPaused ? '1.8' : '5.2'}
              rx="1.6"
              fill={isPaused ? '#fbbf24' : '#38bdf8'}
            />
          </>
        )}
      </svg>
      {mood === 'alert' && (
        <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-slate-900 animate-pulse" />
      )}
    </div>
  );
};
