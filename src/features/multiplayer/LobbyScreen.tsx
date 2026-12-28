import { useState } from 'react';
import { ArrowLeft, KeyRound, Plus, School, Shield, Users } from 'lucide-react';
import { ROLE_META, ROLES, type CampaignSettings, type RoleId } from '../../engine';
import { firebaseClient } from '../../session/firebaseClient';
import type { StoredAdminSession } from '../../session/SessionPort';
import { CampaignSettingsPicker } from '../../components/ui/CampaignSettingsPicker';

type LobbyTab = 'join_room' | 'create_room' | 'join_class' | 'instructor';

interface LobbyScreenProps {
  adminSession: StoredAdminSession | null;
  onAdminAuthenticated: (payload: {
    adminToken: string;
    expiresAt: number;
    firebaseCustomToken: string | null;
  }) => void;
  onRoomJoined: (info: {
    roomCode: string;
    classCode?: string | null;
    role: RoleId;
    playerName: string;
    reclaimPin: string;
  }) => void;
  onOpenClassLobby: (classCode: string) => void;
  onOpenAdminPanel: (classCode: string) => void;
  onBack: () => void;
}

export function LobbyScreen({
  adminSession,
  onAdminAuthenticated,
  onRoomJoined,
  onOpenClassLobby,
  onOpenAdminPanel,
  onBack,
}: LobbyScreenProps) {
  const [tab, setTab] = useState<LobbyTab>('join_room');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Join room form
  const [roomCode, setRoomCode] = useState('');
  const [playerName, setPlayerName] = useState('');
  const [reclaimPin, setReclaimPin] = useState('');
  const [selectedRole, setSelectedRole] = useState<RoleId>('sales');

  // Create room form
  const [hostName, setHostName] = useState('');
  const [hostRole, setHostRole] = useState<RoleId>('sales');
  const [hostPin, setHostPin] = useState('');
  const [roomSettings, setRoomSettings] = useState<CampaignSettings>({
    totalTurns: 12,
    advisorMode: 'guided',
    eventsEnabled: true,
    roundTimerSeconds: 0,
  });

  // Join class form
  const [classCodeInput, setClassCodeInput] = useState('');

  // Instructor portal form
  const [pinInput, setPinInput] = useState('');
  const [instructorName, setInstructorName] = useState('');
  const [numTeams, setNumTeams] = useState(6);
  const [existingClassCode, setExistingClassCode] = useState('');
  const [classSettings, setClassSettings] = useState<CampaignSettings>({
    totalTurns: 12,
    advisorMode: 'guided',
    eventsEnabled: true,
    roundTimerSeconds: 180,
  });

  const handleJoinRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const code = roomCode.trim().toUpperCase();
    const name = playerName.trim();
    const pin = reclaimPin.trim();
    if (code.length !== 6 || !name) {
      setError('Enter a 6-character room code and your name.');
      return;
    }
    if (pin && pin.length < 4) {
      setError('Reconnect PIN must be at least 4 characters, or leave blank for device-only lock.');
      return;
    }
    setBusy(true);
    try {
      await firebaseClient.joinRoom({
        roomCode: code,
        playerName: name,
        role: selectedRole,
        reclaimPin: pin,
      });
      onRoomJoined({ roomCode: code, role: selectedRole, playerName: name, reclaimPin: pin });
    } catch (err) {
      setError((err as Error).message || 'Could not join room.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const name = hostName.trim();
    const pin = hostPin.trim();
    if (!name) {
      setError('Enter your name to host a room.');
      return;
    }
    if (pin && pin.length < 4) {
      setError('Reconnect PIN must be at least 4 characters, or leave blank for device-only lock.');
      return;
    }
    setBusy(true);
    try {
      const created = await firebaseClient.createIndependentRoom(name, roomSettings);
      await firebaseClient.joinRoom({
        roomCode: created.roomCode,
        playerName: name,
        role: hostRole,
        reclaimPin: pin,
      });
      onRoomJoined({
        roomCode: created.roomCode,
        role: hostRole,
        playerName: name,
        reclaimPin: pin,
      });
    } catch (err) {
      setError((err as Error).message || 'Could not create room.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinClass = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const code = classCodeInput.trim().toUpperCase();
    if (code.length !== 6) {
      setError('Enter a valid 6-character class code.');
      return;
    }
    setBusy(true);
    try {
      const teams = await firebaseClient.fetchClassRoster(code);
      if (teams.length === 0) {
        setError(`No active class found with code ${code}.`);
      } else {
        onOpenClassLobby(code);
      }
    } catch (err) {
      setError((err as Error).message || 'Unable to verify class code.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const resp = await firebaseClient.verifyInstructorPin(pinInput.trim());
      if (!resp.valid || !resp.adminToken || !resp.expiresAt) {
        setError(resp.error || 'Invalid instructor PIN.');
      } else {
        onAdminAuthenticated({
          adminToken: resp.adminToken,
          expiresAt: resp.expiresAt,
          firebaseCustomToken: resp.firebaseCustomToken ?? null,
        });
        setPinInput('');
      }
    } catch (err) {
      setError((err as Error).message || 'PIN verification failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminSession) return;
    setError('');
    const name = instructorName.trim();
    if (!name) {
      setError('Enter instructor name.');
      return;
    }
    setBusy(true);
    try {
      const resp = await firebaseClient.callAdminClassApi<{ classCode: string }>(
        adminSession.token,
        {
          action: 'createClass',
          instructorName: name,
          numTeams,
          settings: classSettings,
        }
      );
      onOpenAdminPanel(resp.classCode);
    } catch (err) {
      setError((err as Error).message || 'Failed to create class tournament.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen board-grid-bg py-8 px-4 sm:px-6">
      <div className="max-w-3xl mx-auto space-y-6 animate-enter">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EBE5D9] text-xs font-medium text-[#1C1B18] hover:bg-[#E0D8C8]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>
          <span className="stamp-badge text-xs text-[#7A746A]">Server-authoritative multiplayer</span>
        </div>

        <div className="surface-card rounded-2xl overflow-hidden">
          <div className="px-6 py-5 border-b border-[#1C1B18]/10">
            <h1 className="font-display text-2xl font-medium text-[#1C1B18]">
              Team &amp; Classroom Lobby
            </h1>
            <p className="text-sm text-[#57524A] mt-0.5">
              Play with 1–4 teammates (AI Co-Pilot covers open desks) or launch a synchronized classroom tournament.
            </p>
          </div>

          <div className="px-6 pt-4 border-b border-[#1C1B18]/10 flex flex-wrap gap-2">
            {(
              [
                ['join_room', 'Join Room', Users],
                ['create_room', 'Create Room', Plus],
                ['join_class', 'Join Class', School],
                ['instructor', 'Instructor Portal', Shield],
              ] as const
            ).map(([id, label, IconComp]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setTab(id);
                  setError('');
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border-b-2 transition-colors ${
                  tab === id
                    ? 'border-[#C84B24] text-[#C84B24]'
                    : 'border-transparent text-[#57524A] hover:text-[#1C1B18]'
                }`}
              >
                <IconComp className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <div className="p-6 space-y-5">
            {error && (
              <div
                role="alert"
                className="px-4 py-3 rounded-xl bg-[#FCEAE8] border border-[#C23B32]/25 text-xs text-[#8F241D]"
              >
                {error}
              </div>
            )}

            {tab === 'join_room' && (
              <form onSubmit={handleJoinRoom} className="space-y-4">
                <div className="grid sm:grid-cols-3 gap-3">
                  <div>
                    <label htmlFor="join-code" className="block text-xs font-medium text-[#57524A] mb-1">
                      Room code
                    </label>
                    <input
                      id="join-code"
                      type="text"
                      maxLength={6}
                      value={roomCode}
                      onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                      placeholder="ABC123"
                      className="w-full px-3 py-2 rounded-lg border border-[#1C1B18]/15 bg-white font-mono text-sm uppercase"
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="join-name" className="block text-xs font-medium text-[#57524A] mb-1">
                      Your name
                    </label>
                    <input
                      id="join-name"
                      type="text"
                      maxLength={30}
                      value={playerName}
                      onChange={(e) => setPlayerName(e.target.value)}
                      placeholder="Alex"
                      className="w-full px-3 py-2 rounded-lg border border-[#1C1B18]/15 bg-white text-sm"
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="join-pin" className="block text-xs font-medium text-[#57524A] mb-1">
                      Personal 4-digit PIN
                    </label>
                    <input
                      id="join-pin"
                      type="password"
                      maxLength={8}
                      value={reclaimPin}
                      onChange={(e) => setReclaimPin(e.target.value)}
                      placeholder="Optional (4+ chars)"
                      className="w-full px-3 py-2 rounded-lg border border-[#1C1B18]/15 bg-white font-mono text-sm"
                    />
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-medium text-[#57524A] mb-2">
                    Choose your executive role
                  </span>
                  <div className="grid sm:grid-cols-2 gap-2.5">
                    {ROLES.map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setSelectedRole(r)}
                        className={`text-left p-3 rounded-xl border transition-colors ${
                          selectedRole === r
                            ? 'border-[#C84B24] bg-[#FFF9F6]'
                            : 'border-[#1C1B18]/12 bg-white hover:bg-[#F4F1EA]'
                        }`}
                      >
                        <div className="text-xs font-semibold text-[#1C1B18]">{ROLE_META[r].title}</div>
                        <div className="text-[11px] text-[#7A746A] mt-0.5">{ROLE_META[r].summary}</div>
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 rounded-xl bg-[#C84B24] text-white text-sm font-medium hover:bg-[#A93D1B] disabled:opacity-60"
                >
                  {busy ? 'Joining room...' : 'Join room'}
                </button>
              </form>
            )}

            {tab === 'create_room' && (
              <form onSubmit={handleCreateRoom} className="space-y-4">
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="host-name" className="block text-xs font-medium text-[#57524A] mb-1">
                      Your name (Host)
                    </label>
                    <input
                      id="host-name"
                      type="text"
                      maxLength={30}
                      value={hostName}
                      onChange={(e) => setHostName(e.target.value)}
                      placeholder="Jordan"
                      className="w-full px-3 py-2 rounded-lg border border-[#1C1B18]/15 bg-white text-sm"
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="host-pin" className="block text-xs font-medium text-[#57524A] mb-1">
                      Personal 4-digit PIN
                    </label>
                    <input
                      id="host-pin"
                      type="password"
                      maxLength={8}
                      value={hostPin}
                      onChange={(e) => setHostPin(e.target.value)}
                      placeholder="Optional (4+ chars)"
                      className="w-full px-3 py-2 rounded-lg border border-[#1C1B18]/15 bg-white font-mono text-sm"
                    />
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-medium text-[#57524A] mb-2">Your starting role</span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {ROLES.map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setHostRole(r)}
                        className={`py-2 px-2.5 rounded-lg border text-xs font-medium ${
                          hostRole === r
                            ? 'border-[#C84B24] bg-[#C84B24] text-white'
                            : 'border-[#1C1B18]/12 bg-white text-[#1C1B18]'
                        }`}
                      >
                        {ROLE_META[r].name}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#F4F1EA] border border-[#1C1B18]/8">
                  <CampaignSettingsPicker
                    value={roomSettings}
                    onChange={setRoomSettings}
                    showTimer
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 rounded-xl bg-[#1C1B18] text-white text-sm font-medium hover:bg-[#32302B] disabled:opacity-60"
                >
                  {busy ? 'Creating room...' : 'Create multiplayer room'}
                </button>
              </form>
            )}

            {tab === 'join_class' && (
              <form onSubmit={handleJoinClass} className="space-y-4">
                <div>
                  <label htmlFor="class-code" className="block text-xs font-medium text-[#57524A] mb-1">
                    6-character class tournament code
                  </label>
                  <input
                    id="class-code"
                    type="text"
                    maxLength={6}
                    value={classCodeInput}
                    onChange={(e) => setClassCodeInput(e.target.value.toUpperCase())}
                    placeholder="ENS491"
                    className="w-full px-3 py-2.5 rounded-lg border border-[#1C1B18]/15 bg-white font-mono text-base uppercase tracking-widest"
                    required
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 rounded-xl bg-[#C84B24] text-white text-sm font-medium hover:bg-[#A93D1B] disabled:opacity-60"
                >
                  {busy ? 'Loading teams...' : 'Enter class lobby'}
                </button>
              </form>
            )}

            {tab === 'instructor' && (
              <div className="space-y-5">
                {!adminSession ? (
                  <form onSubmit={handleVerifyPin} className="space-y-4">
                    <div>
                      <label htmlFor="admin-pin" className="block text-xs font-medium text-[#57524A] mb-1">
                        Instructor PIN
                      </label>
                      <div className="relative">
                        <KeyRound className="w-4 h-4 text-[#7A746A] absolute left-3 top-2.5" />
                        <input
                          id="admin-pin"
                          type="password"
                          value={pinInput}
                          onChange={(e) => setPinInput(e.target.value)}
                          placeholder="Enter instructor PIN"
                          className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#1C1B18]/15 bg-white font-mono text-sm"
                          required
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full py-2.5 rounded-xl bg-[#1C1B18] text-white text-sm font-medium hover:bg-[#32302B] disabled:opacity-60"
                    >
                      {busy ? 'Verifying...' : 'Unlock instructor console'}
                    </button>
                  </form>
                ) : (
                  <div className="space-y-6">
                    <form onSubmit={handleCreateClass} className="space-y-4">
                      <h2 className="font-display text-base font-medium text-[#1C1B18]">
                        Launch new classroom tournament
                      </h2>
                      <div className="grid sm:grid-cols-2 gap-3">
                        <div>
                          <label htmlFor="inst-name" className="block text-xs font-medium text-[#57524A] mb-1">
                            Instructor name
                          </label>
                          <input
                            id="inst-name"
                            type="text"
                            maxLength={50}
                            value={instructorName}
                            onChange={(e) => setInstructorName(e.target.value)}
                            placeholder="Prof. Yilmaz"
                            className="w-full px-3 py-2 rounded-lg border border-[#1C1B18]/15 bg-white text-sm"
                            required
                          />
                        </div>
                        <div>
                          <label htmlFor="num-teams" className="block text-xs font-medium text-[#57524A] mb-1">
                            Number of teams (1–40)
                          </label>
                          <input
                            id="num-teams"
                            type="number"
                            min={1}
                            max={40}
                            value={numTeams}
                            onChange={(e) => setNumTeams(Math.max(1, Math.min(40, Number(e.target.value) || 1)))}
                            className="w-full px-3 py-2 rounded-lg border border-[#1C1B18]/15 bg-white font-mono text-sm"
                          />
                        </div>
                      </div>
                      <div className="p-4 rounded-xl bg-[#F4F1EA] border border-[#1C1B18]/8">
                        <CampaignSettingsPicker
                          value={classSettings}
                          onChange={setClassSettings}
                          showTimer
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={busy}
                        className="w-full py-2.5 rounded-xl bg-[#C84B24] text-white text-sm font-medium hover:bg-[#A93D1B] disabled:opacity-60"
                      >
                        {busy ? 'Provisioning teams...' : `Create ${numTeams}-team classroom`}
                      </button>
                    </form>

                    <div className="pt-4 border-t border-[#1C1B18]/10 flex flex-wrap gap-2 items-end">
                      <div className="flex-1 min-w-[180px]">
                        <label htmlFor="reopen-class" className="block text-xs font-medium text-[#57524A] mb-1">
                          Reconnect to existing class code
                        </label>
                        <input
                          id="reopen-class"
                          type="text"
                          maxLength={6}
                          value={existingClassCode}
                          onChange={(e) => setExistingClassCode(e.target.value.toUpperCase())}
                          placeholder="ABC123"
                          className="w-full px-3 py-2 rounded-lg border border-[#1C1B18]/15 bg-white font-mono text-sm uppercase"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const c = existingClassCode.trim().toUpperCase();
                          if (c.length === 6) onOpenAdminPanel(c);
                        }}
                        className="px-4 py-2 rounded-lg bg-[#1C1B18] text-white text-xs font-medium hover:bg-[#32302B]"
                      >
                        Open dashboard
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
