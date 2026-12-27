import { useState } from 'react';
import { ArrowLeft, Bot, Check, Clock, Copy, Play } from 'lucide-react';
import { ROLE_META, ROLES } from '../../engine';
import type { SessionSnapshot } from '../../session/SessionPort';

interface WaitingRoomScreenProps {
  snapshot: SessionSnapshot;
  onStartRoom?: () => void;
  onLeave: () => void;
}

export function WaitingRoomScreen({ snapshot, onStartRoom, onLeave }: WaitingRoomScreenProps) {
  const [copied, setCopied] = useState(false);
  const isClassroom = Boolean(snapshot.classCode);
  const seatedCount = ROLES.filter((r) => Boolean(snapshot.players[r])).length;

  const copyCode = () => {
    if (!snapshot.roomCode) return;
    navigator.clipboard?.writeText(snapshot.roomCode).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="min-h-screen board-grid-bg flex items-center justify-center p-4 sm:p-6">
      <div className="surface-card rounded-2xl max-w-xl w-full p-6 sm:p-8 space-y-6 animate-enter">
        <div className="flex items-start justify-between gap-4">
          <div>
            <span className="stamp-badge text-xs text-[#C84B24]">
              {isClassroom ? `Class ${snapshot.classCode} · ${snapshot.teamName || ''}` : 'Independent multiplayer room'}
            </span>
            <h1 className="font-display text-2xl font-medium text-[#1C1B18] mt-1">
              Pre-game Operations Roster
            </h1>
          </div>
          {snapshot.roomCode && (
            <button
              type="button"
              onClick={copyCode}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1C1B18] text-[#FDFBF7] font-mono text-xs"
            >
              <span>{snapshot.roomCode}</span>
              {copied ? <Check className="w-3.5 h-3.5 text-[#4CC38A]" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          {ROLES.map((role) => {
            const seat = snapshot.players[role];
            const isMe = snapshot.myRole === role;
            return (
              <div
                key={role}
                className={`rounded-xl p-3.5 border ${
                  isMe
                    ? 'border-[#C84B24] bg-[#FFF9F6]'
                    : seat
                    ? 'border-[#1F7A6B]/30 bg-[#E6F4F1]/40'
                    : 'border-dashed border-[#1C1B18]/18 bg-[#F4F1EA]/60'
                }`}
              >
                <div className="text-xs font-semibold text-[#1C1B18]">{ROLE_META[role].title}</div>
                <div className="mt-1 text-xs text-[#57524A] flex items-center gap-1.5">
                  {seat ? (
                    <span>
                      {seat.name} {isMe ? '(You)' : ''}
                    </span>
                  ) : (
                    <>
                      <Bot className="w-3.5 h-3.5 text-[#7A746A]" />
                      <span>Open (AI Co-Pilot ready)</span>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {isClassroom ? (
          <div className="rounded-xl p-4 bg-[#FDF3E3] border border-[#B4690E]/20 flex items-center gap-3 text-xs text-[#57524A]">
            <Clock className="w-4 h-4 text-[#B4690E] shrink-0" />
            <span>
              Seated ({seatedCount}/4 humans). The tournament begins automatically when your instructor starts the class.
            </span>
          </div>
        ) : (
          <div className="space-y-2">
            <p className="text-xs text-[#57524A]">
              Share room code <strong className="font-mono">{snapshot.roomCode}</strong> with teammates, or launch immediately with {seatedCount} human player{seatedCount === 1 ? '' : 's'} (AI Co-Pilot will run remaining desks).
            </p>
            {onStartRoom && (
              <button
                type="button"
                disabled={snapshot.busy}
                onClick={onStartRoom}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#C84B24] text-white text-sm font-medium hover:bg-[#A93D1B] disabled:opacity-60"
              >
                <Play className="w-4 h-4" />
                <span>{snapshot.busy ? 'Starting...' : 'Launch campaign now'}</span>
              </button>
            )}
          </div>
        )}

        <div className="flex justify-between items-center pt-2 border-t border-[#1C1B18]/10">
          <button
            type="button"
            onClick={onLeave}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#57524A] hover:text-[#1C1B18]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Leave room</span>
          </button>
          <span className="font-mono text-[11px] text-[#7A746A]">
            {snapshot.gameState.totalTurns} rounds · {snapshot.gameState.settings.advisorMode}
          </span>
        </div>
      </div>
    </div>
  );
}
