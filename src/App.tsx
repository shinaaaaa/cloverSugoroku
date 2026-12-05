import React from 'react';
import { CornerUpLeft, DoorOpen, Volume2 } from 'lucide-react';
import { useGameStore } from './store/useGameStore';
import { ConsumableBelt } from './ui/components/ConsumableBelt';
import { DealerPortrait } from './ui/components/DealerPortrait';
import { DiceLoadoutPanel } from './ui/components/DiceLoadoutPanel';
import { FloatingVfxLayer } from './ui/components/FloatingVfxLayer';
import { QuotaBar } from './ui/components/QuotaBar';
import { RelicRack } from './ui/components/RelicRack';
import { SugorokuBoard } from './ui/components/SugorokuBoard';
import { RewardDraftOverlay } from './ui/modals/RewardDraftOverlay';
import { RulesAndLoreModal } from './ui/modals/RulesAndLoreModal';
import { RunEndModal } from './ui/modals/RunEndModal';
import { ShopOverlay } from './ui/modals/ShopOverlay';
import { TileChoiceModal } from './ui/modals/TileChoiceModal';

export const App: React.FC = () => {
  const hasEnteredLounge = useGameStore((s) => s.hasEnteredLounge);
  const gameState = useGameStore((s) => s.gameState);
  const screenShake = useGameStore((s) => s.screenShake);
  const tripDose = useGameStore((s) => s.tripDose);
  const displayTurnMult = useGameStore((s) => s.displayTurnMult);
  const isDraftMinimizedToBoard = useGameStore(
    (s) => s.isDraftMinimizedToBoard,
  );
  const isShopMinimizedToBoard = useGameStore((s) => s.isShopMinimizedToBoard);
  const targetingMode = useGameStore((s) => s.targetingMode);

  const enterLounge = useGameStore((s) => s.enterLounge);
  const setDraftMinimizedToBoard = useGameStore(
    (s) => s.setDraftMinimizedToBoard,
  );
  const setShopMinimizedToBoard = useGameStore(
    (s) => s.setShopMinimizedToBoard,
  );

  const currentMult = displayTurnMult ?? gameState.round.turnMultiplier;
  const effectiveTripIntensity = Math.min(
    1,
    tripDose + Math.max(0, (currentMult - 1) * 0.14),
  );

  if (!hasEnteredLounge) {
    return (
      <div className="lounge-app" id="splash-entrance-screen">
        <div
          className="modal-backdrop"
          style={{ background: 'rgba(4, 8, 6, 0.92)' }}
        >
          <div
            className="lounge-modal-card"
            style={{ maxWidth: '680px', width: '94%' }}
          >
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '235px 1fr',
                gap: '18px',
                alignItems: 'center',
              }}
            >
              <DealerPortrait interactive={false} minHeight={300} />

              <div>
                <div
                  style={{
                    fontSize: '0.68rem',
                    letterSpacing: '0.18em',
                    color: 'var(--brass-bright)',
                    marginBottom: '4px',
                  }}
                >
                  B1F // CLOSED BACKROOM
                </div>
                <h1
                  style={{
                    margin: '0 0 8px',
                    fontFamily: 'var(--font-display)',
                    fontSize: '1.85rem',
                    color: 'var(--ink-ivory)',
                  }}
                >
                  CLOVER ROOM
                </h1>
                <p
                  style={{
                    fontSize: '0.82rem',
                    lineHeight: 1.65,
                    color: 'var(--ink-parchment)',
                    margin: '0 0 14px',
                  }}
                >
                  雑居ビルの地下、閉店後の店舗跡を住居にした静かな部屋。
                  <br />
                  出されたぬるい「クローバー茶」に口をつけると、古いラジカセの低音と遊戯台の数字だけが妙に鮮やかに浮き上がっていく——。
                </p>

                <div
                  style={{
                    fontSize: '0.72rem',
                    color: 'var(--ink-muted)',
                    marginBottom: '14px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  <Volume2 size={14} color="var(--clover-bright)" />
                  <span>
                    サウンド自動合成（重低音クラブビート × 16bitファンク）・完全オフライン対応
                  </span>
                </div>

                <button
                  type="button"
                  id="enter-room-btn"
                  className="brass-primary-btn"
                  style={{
                    width: '100%',
                    justifyContent: 'center',
                    padding: '13px 18px',
                    fontSize: '0.96rem',
                  }}
                  onClick={enterLounge}
                >
                  <DoorOpen size={18} />
                  <span>部屋に入って座卓につく</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const shakeClass =
    screenShake === 'heavy'
      ? 'shake-heavy'
      : screenShake === 'light'
        ? 'shake-light'
        : '';

  const showFloatingReturnToDraft =
    gameState.phase === 'REWARD_DRAFT' &&
    isDraftMinimizedToBoard &&
    targetingMode.kind === 'none';

  const showFloatingReturnToShop =
    gameState.phase === 'SHOP' &&
    isShopMinimizedToBoard &&
    targetingMode.kind === 'none';

  return (
    <div
      className={`lounge-app ${shakeClass} ${
        effectiveTripIntensity >= 0.45 ? 'is-tripping' : ''
      }`}
      style={
        {
          '--trip-intensity': effectiveTripIntensity.toFixed(3),
        } as React.CSSProperties
      }
    >
      {/* Ambient Upper-Trip Peripheral Halo (escalates with Clover Tea & Mult while Chloé stays calm) */}
      <div className="upper-trip-aura" aria-hidden="true" />

      <QuotaBar />

      {(showFloatingReturnToDraft || showFloatingReturnToShop) && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'center',
            padding: '6px 14px 0',
          }}
        >
          <button
            type="button"
            className="brass-primary-btn"
            onClick={() => {
              if (showFloatingReturnToDraft) setDraftMinimizedToBoard(false);
              if (showFloatingReturnToShop) setShopMinimizedToBoard(false);
            }}
          >
            <CornerUpLeft size={15} />
            <span>
              {showFloatingReturnToDraft
                ? '報酬タイル選択画面に戻る'
                : '交換棚（ショップ）画面に戻る'}
            </span>
          </button>
        </div>
      )}

      <main className="tabletop-main">
        <SugorokuBoard />

        <aside className="deck-sidebar">
          <RelicRack />
          <DiceLoadoutPanel />
          <ConsumableBelt />
        </aside>
      </main>

      <TileChoiceModal />
      <RewardDraftOverlay />
      <ShopOverlay />
      <RunEndModal />
      <RulesAndLoreModal />
      <FloatingVfxLayer />
    </div>
  );
};

export default App;
