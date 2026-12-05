import React from 'react';
import { Shirt } from 'lucide-react';
import { useGameStore } from '../../store/useGameStore';
import {
  type ChloeExpression,
  getChloeBondLabel,
  getChloeBondStage,
  getChloePortraitUrl,
} from '../dealer/chloeDialogue';

const ALL_EXPRESSIONS: readonly ChloeExpression[] = [
  'idle',
  'smug',
  'flustered',
  'shop',
];

interface DealerPortraitProps {
  readonly forcedExpression?: ChloeExpression;
  readonly overrideSpeech?: string;
  readonly minHeight?: number;
  readonly interactive?: boolean;
}

export const DealerPortrait: React.FC<DealerPortraitProps> = ({
  forcedExpression,
  overrideSpeech,
  minHeight,
  interactive = true,
}) => {
  const chloeExpression = useGameStore((s) => s.chloeExpression);
  const chloeSpeech = useGameStore((s) => s.chloeSpeech);
  const chloeSpeechSeq = useGameStore((s) => s.chloeSpeechSeq);
  const chloeOutfit = useGameStore((s) => s.chloeOutfit);
  const isBonusOutfitUnlocked = useGameStore((s) => s.isBonusOutfitUnlocked);
  const roundNumber = useGameStore((s) => s.gameState.round.roundNumber);
  const isEndlessMode = useGameStore((s) => s.gameState.isEndlessMode);
  const pokeChloe = useGameStore((s) => s.pokeChloe);
  const toggleChloeOutfit = useGameStore((s) => s.toggleChloeOutfit);

  const activeExpression = forcedExpression ?? chloeExpression;
  const activeSpeech = overrideSpeech ?? chloeSpeech;
  const bondStage = getChloeBondStage(roundNumber, isEndlessMode);

  return (
    <div
      id="dealer-chloe-portrait"
      className="dealer-stage-col"
      style={minHeight ? { minHeight: `${minHeight}px` } : undefined}
      onClick={interactive ? pokeChloe : undefined}
      title={interactive ? 'クリックでクロエに話しかける' : undefined}
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      onKeyDown={
        interactive
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                pokeChloe();
              }
            }
          : undefined
      }
    >
      <div className="dealer-portrait-layers">
        {ALL_EXPRESSIONS.map((expr) => (
          <img
            key={`${chloeOutfit}-${expr}`}
            src={getChloePortraitUrl(expr, chloeOutfit)}
            alt={`Chloé (${expr})`}
            className={`dealer-portrait-img ${
              activeExpression === expr ? 'is-active' : ''
            }`}
            draggable={false}
          />
        ))}
      </div>

      <div className="dealer-vignette" />

      <div className="dealer-nameplate">
        <span className={`dealer-mood-dot ${activeExpression}`} />
        <span className="dealer-nameplate-title">黒江</span>
        <span
          style={{
            fontSize: '0.56rem',
            color: 'var(--ink-muted)',
            fontFamily: 'var(--font-body)',
            whiteSpace: 'nowrap',
          }}
        >
          {getChloeBondLabel(bondStage)}
        </span>
      </div>

      {interactive && (
        <div
          style={{
            position: 'absolute',
            top: '8px',
            right: '8px',
            zIndex: 4,
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
          }}
        >
          <button
            type="button"
            id="toggle-chloe-outfit-btn"
            onClick={(e) => {
              e.stopPropagation();
              toggleChloeOutfit();
            }}
            title={
              chloeOutfit === 'bonus'
                ? '通常衣装（シャツ）に戻す'
                : isBonusOutfitUnlocked
                  ? '特典衣装（深夜くつろぎ着）に切替'
                  : '深夜くつろぎ衣装を試着・切替'
            }
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '3px',
              padding: '3px 7px',
              borderRadius: '999px',
              background:
                chloeOutfit === 'bonus'
                  ? 'rgba(212, 168, 83, 0.28)'
                  : 'rgba(12, 18, 14, 0.85)',
              border: '1px solid rgba(194, 150, 72, 0.45)',
              fontSize: '0.56rem',
              color:
                chloeOutfit === 'bonus'
                  ? 'var(--brass-bright)'
                  : 'var(--ink-muted)',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            <Shirt size={10} />
            <span>{chloeOutfit === 'bonus' ? '深夜着' : '衣装'}</span>
          </button>
        </div>
      )}

      <div key={chloeSpeechSeq} className="dealer-speech-box">
        <p className="dealer-speech-text">{activeSpeech}</p>
      </div>
    </div>
  );
};
