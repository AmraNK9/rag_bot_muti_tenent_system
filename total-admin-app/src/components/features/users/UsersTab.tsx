import React, { useState, useEffect, useCallback } from 'react';
import { AdminUser } from '../../../types';
import { getUsers, createUser, resetUserPassword, grantCredits } from '../../../api/client';

// ─── Password Reset Modal ─────────────────────────────────────────────────────
interface ResetModalProps {
  user: AdminUser;
  onClose: () => void;
  onSuccess: () => void;
}

const ResetPasswordModal: React.FC<ResetModalProps> = ({ user, onClose, onSuccess }) => {
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await resetUserPassword(user.id, newPassword);
      if (res.success) {
        onSuccess();
        onClose();
      } else {
        setError(res.error || 'Reset failed.');
      }
    } catch (err: any) {
      setError(err?.response?.data?.error || err.message || 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 1000,
        background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(6px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: 16,
      }}
      onClick={onClose}
    >
      <div
        className="card"
        style={{ width: '100%', maxWidth: 420, padding: '28px 32px' }}
        onClick={e => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 }}>
          <div>
            <h3 style={{ fontSize: '1rem', fontWeight: 600, margin: 0 }}>Reset Password</h3>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: 4 }}>
              {user.name} · <span style={{ fontFamily: 'monospace' }}>{user.email}</span>
            </p>
          </div>
          <button
            onClick={onClose}
            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '1.2rem', padding: 4 }}
          >×</button>
        </div>

        {error && (
          <div className="alert-box alert-error" style={{ marginBottom: 16 }}>⚠️ {error}</div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="form-group" style={{ margin: 0 }}>
            <label>New Password</label>
            <div style={{ position: 'relative' }}>
              <input
                type={showPassword ? 'text' : 'password'}
                placeholder="••••••••  (min 6 characters)"
                value={newPassword}
                onChange={e => setNewPassword(e.target.value)}
                required
                autoComplete="new-password"
                autoFocus
                style={{ paddingRight: 56 }}
              />
              <button
                type="button"
                onClick={() => setShowPassword(v => !v)}
                style={{
                  position: 'absolute', right: 12, top: '50%',
                  transform: 'translateY(-50%)', background: 'none',
                  border: 'none', cursor: 'pointer', color: 'var(--text-muted)',
                  fontSize: '0.8rem', padding: 4, fontFamily: 'inherit',
                }}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
            <button type="button" className="btn btn-secondary" onClick={onClose} style={{ flex: 1, minHeight: 40 }}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={loading} style={{ flex: 1, minHeight: 40 }}>
              {loading ? (
                <><div className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} /> Saving…</>
              ) : '🔑 Reset Password'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ─── Grant Credits Modal ──────────────────────────────────────────────────────
interface GrantCreditsModalProps {
  user: AdminUser;
  onClose: () => void;
  onSuccess: (msg: string) => void;
}

const GrantCreditsModal: React.FC<GrantCreditsModalProps> = ({ user, onClose, onSuccess }) => {
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amount);
    if (!amount || isNaN(num) || num <= 0 || !Number.isInteger(num)) {
      setError('Enter a valid whole number greater than 0.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await grantCredits(user.id, num, note || undefined);
      if (res.success) {
        onSuccess(`✅ Granted ${num.toLocaleString()} credits to "${user.name}". New balance: ${res.newBalance?.toLocaleString() ?? '?'}`);
        onClose();
      } else {
        setError(res.error || 'Failed to grant credits.');
      }
    } catch (err: any) {
      setError(err?.response?.data?.error || err.message || 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 1000,
        background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(6px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: 16,
      }}
      onClick={onClose}
    >
      <div
        className="card"
        style={{ width: '100%', maxWidth: 440, padding: '28px 32px' }}
        onClick={e => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6 }}>
          <div>
            <h3 style={{ fontSize: '1rem', fontWeight: 600, margin: 0 }}>🎁 Grant Credits</h3>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: 4 }}>
              {user.name} · <span style={{ fontFamily: 'monospace' }}>{user.email}</span>
            </p>
          </div>
          <button
            onClick={onClose}
            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '1.2rem', padding: 4 }}
          >×</button>
        </div>

        {/* Warning badge */}
        <div style={{
          background: 'rgba(251,191,36,0.1)', border: '1px solid rgba(251,191,36,0.35)',
          borderRadius: 8, padding: '8px 12px', marginBottom: 18, fontSize: '0.78rem',
          color: '#b45309', display: 'flex', gap: 6, alignItems: 'flex-start',
        }}>
          <span>⚠️</span>
          <span>For <strong>sponsors / testers only</strong>. Credits are added directly — no invoice, no reseller, no finance trail.</span>
        </div>

        {error && (
          <div className="alert-box alert-error" style={{ marginBottom: 14 }}>⚠️ {error}</div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="form-group" style={{ margin: 0 }}>
            <label>Credits to add <span style={{ color: 'var(--danger)' }}>*</span></label>
            <input
              type="number"
              min="1"
              step="1"
              placeholder="e.g. 500"
              value={amount}
              onChange={e => setAmount(e.target.value)}
              required
              autoFocus
            />
          </div>

          <div className="form-group" style={{ margin: 0 }}>
            <label>
              Note{' '}
              <span style={{ color: 'var(--text-muted)', fontWeight: 400, fontSize: '0.78rem' }}>(Optional — for logs only)</span>
            </label>
            <input
              type="text"
              placeholder="e.g. Beta tester, Sponsor grant Q3"
              value={note}
              onChange={e => setNote(e.target.value)}
              maxLength={120}
            />
          </div>

          <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
            <button type="button" className="btn btn-secondary" onClick={onClose} style={{ flex: 1, minHeight: 40 }}>
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={loading}
              style={{ flex: 1, minHeight: 40, background: 'linear-gradient(135deg, #059669, #10b981)' }}
            >
              {loading ? (
                <><div className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} /> Granting…</>
              ) : '🎁 Grant Credits'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ─── Main UsersTab ────────────────────────────────────────────────────────────
export const UsersTab: React.FC = () => {
  // List state
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [listError, setListError] = useState('');
  const [search, setSearch] = useState('');

  // Create form state
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createSuccess, setCreateSuccess] = useState('');
  const [createError, setCreateError] = useState('');

  // Password reset state
  const [resetTarget, setResetTarget] = useState<AdminUser | null>(null);
  const [resetSuccess, setResetSuccess] = useState('');

  // Grant credits state
  const [grantTarget, setGrantTarget] = useState<AdminUser | null>(null);
  const [grantSuccess, setGrantSuccess] = useState('');

  const fetchUsers = useCallback(async () => {
    setLoadingUsers(true);
    setListError('');
    try {
      const res = await getUsers();
      if (res.success) setUsers(res.users || []);
      else setListError(res.error || 'Failed to load users.');
    } catch (err: any) {
      setListError(err?.response?.data?.error || err.message || 'Failed to load users.');
    } finally {
      setLoadingUsers(false);
    }
  }, []);

  useEffect(() => { fetchUsers(); }, [fetchUsers]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateSuccess('');
    setCreateError('');
    setCreating(true);
    try {
      const res = await createUser({ name, email, password, referralCode: referralCode || undefined });
      if (res.success) {
        setCreateSuccess(`✅ User "${res.admin?.name || name}" created! (ID: ${res.admin?.id})`);
        setName(''); setEmail(''); setPassword(''); setReferralCode('');
        fetchUsers();
      } else {
        setCreateError(res.error || 'Failed to create user.');
      }
    } catch (err: any) {
      setCreateError(err?.response?.data?.error || err.message || 'Something went wrong.');
    } finally {
      setCreating(false);
    }
  };

  const filteredUsers = users.filter(u =>
    u.name.toLowerCase().includes(search.toLowerCase()) ||
    u.email.toLowerCase().includes(search.toLowerCase())
  );

  const formatDate = (d: string) =>
    new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>

      {/* ── Create User Card ── */}
      <div className="card" style={{ padding: '24px 28px' }}>
        <h2 style={{ fontSize: '1rem', fontWeight: 600, marginBottom: 4 }}>Create New User</h2>
        <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: 20 }}>
          Manually create a chatbot-admin account. The user can log in immediately.
        </p>

        {createSuccess && (
          <div className="alert-box alert-success" style={{ marginBottom: 16 }}>{createSuccess}</div>
        )}
        {createError && (
          <div className="alert-box alert-error" style={{ marginBottom: 16 }}>⚠️ {createError}</div>
        )}

        <form onSubmit={handleCreate}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px 16px' }}>
            <div className="form-group" style={{ margin: 0 }}>
              <label>Name <span style={{ color: 'var(--danger)' }}>*</span></label>
              <input
                type="text" placeholder="e.g. Acme Corp"
                value={name} onChange={e => setName(e.target.value)}
                required autoComplete="off"
              />
            </div>

            <div className="form-group" style={{ margin: 0 }}>
              <label>Email <span style={{ color: 'var(--danger)' }}>*</span></label>
              <input
                type="email" placeholder="user@example.com"
                value={email} onChange={e => setEmail(e.target.value)}
                required autoComplete="off"
              />
            </div>

            <div className="form-group" style={{ margin: 0 }}>
              <label>Password <span style={{ color: 'var(--danger)' }}>*</span></label>
              <div style={{ position: 'relative' }}>
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••"
                  value={password} onChange={e => setPassword(e.target.value)}
                  required autoComplete="new-password"
                  style={{ paddingRight: 52 }}
                />
                <button
                  type="button" onClick={() => setShowPassword(v => !v)}
                  style={{
                    position: 'absolute', right: 12, top: '50%',
                    transform: 'translateY(-50%)', background: 'none',
                    border: 'none', cursor: 'pointer', color: 'var(--text-muted)',
                    fontSize: '0.78rem', padding: 4, fontFamily: 'inherit',
                  }}
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>

            <div className="form-group" style={{ margin: 0 }}>
              <label>
                Referral Code{' '}
                <span style={{ color: 'var(--text-muted)', fontWeight: 400, fontSize: '0.78rem' }}>(Optional)</span>
              </label>
              <input
                type="text" placeholder="Reseller ID"
                value={referralCode} onChange={e => setReferralCode(e.target.value)}
                autoComplete="off"
              />
            </div>
          </div>

          <button
            type="submit" className="btn btn-primary"
            disabled={creating}
            style={{ marginTop: 16, minHeight: 40, minWidth: 160 }}
          >
            {creating ? (
              <><div className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} /> Creating…</>
            ) : '＋ Create User'}
          </button>
        </form>
      </div>

      {/* ── User List Card ── */}
      <div className="card" style={{ padding: '24px 28px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h2 style={{ fontSize: '1rem', fontWeight: 600, margin: 0 }}>
              All Users
              <span style={{
                marginLeft: 8, background: 'var(--primary-glow)', color: 'var(--primary)',
                borderRadius: 99, padding: '2px 10px', fontSize: '0.78rem', fontWeight: 500,
              }}>{users.length}</span>
            </h2>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input
              type="text"
              placeholder="Search name or email…"
              value={search}
              onChange={e => setSearch(e.target.value)}
              style={{ minWidth: 220, height: 36, fontSize: '0.85rem' }}
            />
            <button
              className="btn btn-secondary"
              onClick={fetchUsers}
              disabled={loadingUsers}
              style={{ height: 36, padding: '0 14px', fontSize: '0.82rem', whiteSpace: 'nowrap' }}
            >
              {loadingUsers ? <div className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} /> : '↻ Refresh'}
            </button>
          </div>
        </div>

        {grantSuccess && (
          <div className="alert-box alert-success" style={{ marginBottom: 14 }}>{grantSuccess}</div>
        )}

        {resetSuccess && (
          <div className="alert-box alert-success" style={{ marginBottom: 14 }}>{resetSuccess}</div>
        )}

        {listError && (
          <div className="alert-box alert-error" style={{ marginBottom: 14 }}>⚠️ {listError}</div>
        )}

        {loadingUsers ? (
          <div style={{ textAlign: 'center', padding: '48px 0', color: 'var(--text-muted)' }}>
            <div className="spinner" style={{ margin: '0 auto 12px', width: 28, height: 28 }} />
            Loading users…
          </div>
        ) : filteredUsers.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '48px 0', color: 'var(--text-muted)' }}>
            {search ? 'No users match your search.' : 'No standalone users found.'}
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-glass)' }}>
                  {['ID', 'Name', 'Email', 'Created', 'Actions'].map(h => (
                    <th key={h} style={{
                      padding: '8px 12px', textAlign: 'left',
                      color: 'var(--text-muted)', fontWeight: 500,
                      fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.05em',
                      whiteSpace: 'nowrap',
                    }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((user, i) => (
                  <tr
                    key={user.id}
                    style={{
                      borderBottom: i < filteredUsers.length - 1 ? '1px solid var(--border-glass)' : 'none',
                      transition: 'background 0.15s',
                    }}
                    onMouseEnter={e => (e.currentTarget.style.background = 'rgba(139,92,246,0.04)')}
                    onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                  >
                    <td style={{ padding: '12px 12px', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                      #{user.id}
                    </td>
                    <td style={{ padding: '12px 12px', fontWeight: 500 }}>{user.name}</td>
                    <td style={{ padding: '12px 12px', color: 'var(--text-muted)', fontFamily: 'monospace', fontSize: '0.82rem' }}>
                      {user.email}
                    </td>
                    <td style={{ padding: '12px 12px', color: 'var(--text-muted)', fontSize: '0.8rem', whiteSpace: 'nowrap' }}>
                      {formatDate(user.created_at)}
                    </td>
                    <td style={{ padding: '12px 12px' }}>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button
                          className="btn btn-secondary"
                          onClick={() => { setGrantSuccess(''); setResetSuccess(''); setGrantTarget(user); }}
                          style={{ fontSize: '0.78rem', padding: '5px 12px', height: 30, color: '#059669', borderColor: 'rgba(5,150,105,0.4)' }}
                        >
                          🎁 Grant Credits
                        </button>
                        <button
                          className="btn btn-secondary"
                          onClick={() => { setResetSuccess(''); setGrantSuccess(''); setResetTarget(user); }}
                          style={{ fontSize: '0.78rem', padding: '5px 12px', height: 30 }}
                        >
                          🔑 Reset Password
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── Password Reset Modal ── */}
      {resetTarget && (
        <ResetPasswordModal
          user={resetTarget}
          onClose={() => setResetTarget(null)}
          onSuccess={() => setResetSuccess(`✅ Password for "${resetTarget.name}" has been reset successfully.`)}
        />
      )}

      {/* ── Grant Credits Modal ── */}
      {grantTarget && (
        <GrantCreditsModal
          user={grantTarget}
          onClose={() => setGrantTarget(null)}
          onSuccess={(msg) => setGrantSuccess(msg)}
        />
      )}
    </div>
  );
};
