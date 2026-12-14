import { motion } from 'motion/react';
import type { FortuneMissBlessing } from '../utils/logic';
import { DAILY_FORTUNE_LIMIT } from '../utils/logic';

interface FortuneShakerSceneProps {
  isJade?: boolean;
}

/**
 * Animated Xianxia bamboo fortune cylinder ("Lắc Ống Xăm") ritual.
 * Shakes the lacquered cylinder, rattles bamboo slips, and floats a glowing
 * golden slip upward with shimmering sparks before revealing the fortune result.
 */
export function FortuneShakerScene({ isJade = false }: FortuneShakerSceneProps) {
  const bodyFill = isJade ? '#144559' : '#6e1928';
  const bodyStroke = isJade ? '#8be2f5' : '#e6be70';
  const accentGlow = isJade ? 'rgba(139,226,245,0.45)' : 'rgba(230,190,112,0.5)';
  const slipFill = isJade ? '#d7f7ff' : '#f7dfa4';
  const slipTip = isJade ? '#2c7da0' : '#b83343';

  return (
    <div
      data-testid="fortune-shaking-scene"
      className="py-5 flex flex-col items-center justify-center space-y-4 select-none overflow-hidden"
    >
      <div className="relative w-44 h-44 flex items-center justify-center">
        {/* Pulsing golden/jade halo behind the bamboo cylinder */}
        <motion.div
          aria-hidden="true"
          className="absolute w-32 h-32 rounded-full blur-2xl"
          style={{ background: accentGlow }}
          animate={{
            scale: [0.85, 1.2, 0.92, 1.25],
            opacity: [0.35, 0.75, 0.45, 0.9],
          }}
          transition={{ duration: 1.65, ease: 'easeInOut' }}
        />

        {/* Floating golden sparks */}
        {[
          { left: '16%', top: '26%', delay: 0.1 },
          { left: '78%', top: '22%', delay: 0.28 },
          { left: '22%', top: '70%', delay: 0.45 },
          { left: '80%', top: '66%', delay: 0.6 },
          { left: '50%', top: '10%', delay: 0.95 },
        ].map((sp, i) => (
          <motion.span
            key={i}
            aria-hidden="true"
            className="absolute w-2 h-2 rounded-full"
            style={{
              left: sp.left,
              top: sp.top,
              background: isJade ? '#b8f2ff' : '#fde68a',
              boxShadow: `0 0 10px ${isJade ? '#7fd2e6' : '#f5d48f'}`,
            }}
            initial={{ opacity: 0, scale: 0.2, y: 6 }}
            animate={{
              opacity: [0, 1, 0.2, 1, 0],
              scale: [0.3, 1.25, 0.7, 1.15, 0.2],
              y: [8, -10, -18],
            }}
            transition={{
              duration: 1.35,
              delay: sp.delay,
              ease: 'easeOut',
            }}
          />
        ))}

        {/* Shaking Fortune Bamboo Tube SVG */}
        <motion.div
          className="relative z-10 flex items-center justify-center"
          animate={{
            rotate: [0, -14, 14, -12, 12, -9, 9, -4, 3, 0],
            y: [0, -5, 3, -7, 2, -5, 2, -2, 0],
          }}
          transition={{
            duration: 1.15,
            ease: 'easeInOut',
          }}
        >
          <svg
            width="136"
            height="156"
            viewBox="0 0 136 156"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            {/* Background bamboo slips rattling inside */}
            <motion.g
              animate={{ y: [0, -8, 2, -9, 1, -6, 0] }}
              transition={{ duration: 1.1, ease: 'easeInOut' }}
            >
              <rect
                x="44"
                y="26"
                width="8"
                height="54"
                rx="3"
                transform="rotate(-11 44 26)"
                fill={slipFill}
                stroke={bodyStroke}
                strokeWidth="1"
              />
              <rect
                x="45"
                y="26"
                width="6"
                height="11"
                rx="2"
                transform="rotate(-11 44 26)"
                fill={slipTip}
              />

              <rect
                x="80"
                y="24"
                width="8"
                height="54"
                rx="3"
                transform="rotate(12 80 24)"
                fill={slipFill}
                stroke={bodyStroke}
                strokeWidth="1"
              />
              <rect
                x="81"
                y="24"
                width="6"
                height="11"
                rx="2"
                transform="rotate(12 80 24)"
                fill={slipTip}
              />

              <rect
                x="55"
                y="22"
                width="8"
                height="56"
                rx="3"
                transform="rotate(-4 55 22)"
                fill={slipFill}
                stroke={bodyStroke}
                strokeWidth="1"
              />
              <rect
                x="71"
                y="23"
                width="8"
                height="56"
                rx="3"
                transform="rotate(5 71 23)"
                fill={slipFill}
                stroke={bodyStroke}
                strokeWidth="1"
              />
            </motion.g>

            {/* The Chosen Glowing Slip rising out at the end of the shake */}
            <motion.g
              initial={{ y: 18, opacity: 0.9 }}
              animate={{
                y: [18, 12, 16, 10, -24, -20],
                opacity: [0.9, 1, 1, 1, 1, 1],
              }}
              transition={{
                duration: 1.65,
                times: [0, 0.25, 0.45, 0.65, 0.88, 1],
                ease: 'easeOut',
              }}
            >
              <rect
                x="62"
                y="18"
                width="12"
                height="64"
                rx="4"
                fill="#fff6d6"
                stroke={bodyStroke}
                strokeWidth="1.6"
              />
              <rect x="63.5" y="19.5" width="9" height="14" rx="2.5" fill={slipTip} />
              <circle cx="68" cy="43" r="2.2" fill={slipTip} />
              <line
                x1="68"
                y1="49"
                x2="68"
                y2="66"
                stroke={slipTip}
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeDasharray="3 3"
              />
            </motion.g>

            {/* Cylinder mouth back rim */}
            <ellipse
              cx="68"
              cy="64"
              rx="32"
              ry="9"
              fill="#120810"
              stroke={bodyStroke}
              strokeWidth="2"
            />

            {/* Main lacquered cylinder body */}
            <path
              d="M36 64 L41 136 C41 142 53 146 68 146 C83 146 95 142 95 136 L100 64 Z"
              fill={bodyFill}
              stroke={bodyStroke}
              strokeWidth="2.2"
            />

            {/* Decorative antique gold bands */}
            <path
              d="M37 78 C49 84 87 84 99 78"
              stroke={bodyStroke}
              strokeWidth="2.2"
              strokeOpacity="0.85"
            />
            <path
              d="M40 124 C52 130 84 130 96 124"
              stroke={bodyStroke}
              strokeWidth="2.2"
              strokeOpacity="0.85"
            />

            {/* Center seal medallion ("QUẺ") */}
            <circle
              cx="68"
              cy="103"
              r="16"
              fill="#1a0b14"
              stroke={bodyStroke}
              strokeWidth="2"
            />
            <circle
              cx="68"
              cy="103"
              r="12"
              stroke={bodyStroke}
              strokeWidth="1"
              strokeDasharray="2.5 2.5"
              strokeOpacity="0.8"
            />
            <text
              x="68"
              y="108"
              textAnchor="middle"
              fill={bodyStroke}
              fontSize="13"
              fontWeight="700"
              fontFamily="serif"
            >
              籤
            </text>
          </svg>
        </motion.div>
      </div>

      <div className="space-y-1 text-center">
        <motion.p
          className="font-display-serif text-lg font-bold text-[#fde68a]"
          animate={{ opacity: [0.65, 1, 0.65] }}
          transition={{ duration: 0.9, repeat: Infinity, ease: 'easeInOut' }}
        >
          Đang lắc ống xăm cầu duyên...
        </motion.p>
        <p className="text-[11px] text-slate-300">
          Linh xăm đang hiển lộ...
        </p>
      </div>
    </div>
  );
}

interface FortuneMissedSlipCardProps {
  blessing: FortuneMissBlessing;
  remainingFortuneDraws: number;
  primaryBtnClass: string;
  onRetry?: () => void;
}

export function FortuneMissedSlipCard({
  blessing,
  remainingFortuneDraws,
  primaryBtnClass,
  onRetry,
}: FortuneMissedSlipCardProps) {
  return (
    <motion.div
      data-testid="fortune-missed-card"
      initial={{ opacity: 0, scale: 0.9, y: 14 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: 0.4, ease: 'easeOut' }}
      className="space-y-3 text-xs"
    >
      <div className="rounded-2xl p-4 bg-black/45 border border-[#e6be70]/40 space-y-2.5 relative overflow-hidden">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-[#e6be70]/40 text-[10px] font-bold tracking-widest text-[#fde68a]">
          <span>🍃</span>
          <span>QUẺ {blessing.seal} • KHÔNG CÓ CODE</span>
        </div>

        <h4 className="font-display-serif text-xl font-bold text-[#fff7e8]">
          {blessing.title}
        </h4>

        <p className="font-display-serif italic text-sm text-[#fde68a]/95 leading-relaxed px-1">
          {blessing.verse}
        </p>

        <p className="text-[11px] text-slate-300 leading-relaxed pt-1 border-t border-white/10">
          {blessing.tip}
        </p>
      </div>

      <p className="text-[11px] font-semibold text-slate-200">
        {remainingFortuneDraws > 0
          ? `✨ Còn ${remainingFortuneDraws}/${DAILY_FORTUNE_LIMIT} lượt gieo quẻ hôm nay`
          : `🌙 Bạn đã dùng hết ${DAILY_FORTUNE_LIMIT}/${DAILY_FORTUNE_LIMIT} lượt hôm nay • Mở lại vào 00:00 ngày mai`}
      </p>

      {remainingFortuneDraws > 0 && onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className={`w-full py-2.5 rounded-full text-xs font-bold cursor-pointer ${primaryBtnClass}`}
        >
          🎲 Lắc Ống Xăm Lần Nữa
        </button>
      )}
    </motion.div>
  );
}
