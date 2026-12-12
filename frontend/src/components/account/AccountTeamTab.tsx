import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  TEAM_MEMBER_STATUS,
  USER_ROLE,
  type TeamMemberDto,
  type TeamMemberStatus,
} from '@yng/shared';
import { ArrowUpRight, Mail, Plus, ShieldCheck, UserCheck, UserCog, UserX } from 'lucide-react';
import { useCallback, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { translateLocale, type TranslationKey } from '../../context/publicDictionary';
import { AdminFeedbackBanner } from '../admin/AdminFeedbackBanner';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { IconTooltip } from '../ui/IconTooltip';
import { Modal } from '../ui/Modal';
import { PhoneInput } from '../ui/PhoneInput';
import { CardSkeleton } from '../ui/Skeleton';
import { useToast } from '../ui/toastContext';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  adminTeamQueryKeys,
  changeTeamMemberRole,
  inviteStaffMember,
  listAdminAuditLogs,
  listTeamMembers,
  resendStaffInvite,
  setTeamMemberStatus,
} from '../../services/adminTeamService';
import { formatWibDateTime } from '../../services/orderService';
import { extractApiError } from '../../utils/apiError';
import { formatWhatsApp } from '../../utils/phone';

interface SectionFeedback {
  variant: 'error' | 'success';
  message: string;
  details?: string[];
}

function getStatusBadgeClass(status: TeamMemberStatus): string {
  switch (status) {
    case TEAM_MEMBER_STATUS.ACTIVE:
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    case TEAM_MEMBER_STATUS.PENDING_ACTIVATION:
      return 'border-amber-200 bg-amber-50 text-amber-800';
    case TEAM_MEMBER_STATUS.INACTIVE:
    default:
      return 'border-line bg-stone text-ink-muted';
  }
}

type StaffRoleValue = typeof USER_ROLE.ADMIN | typeof USER_ROLE.SUPERADMIN;

export interface AccountTeamTabProps {
  forceIndonesian?: boolean;
}

export function AccountTeamTab({ forceIndonesian = false }: AccountTeamTabProps = {}) {
  const { user } = useAuth();
  const { pick: ctxPick, t: ctxT } = useLanguage();
  const t = useCallback(
    (key: TranslationKey, vars?: Record<string, string | number>) =>
      forceIndonesian ? translateLocale('id', key, vars) : ctxT(key, vars),
    [ctxT, forceIndonesian]
  );
  const pick = useCallback(
    <T,>(idVal: T, enVal: T): T => (forceIndonesian ? idVal : ctxPick(idVal, enVal)),
    [ctxPick, forceIndonesian]
  );
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const teamQuery = useQuery({
    queryKey: adminTeamQueryKeys.members,
    queryFn: listTeamMembers,
  });

  const recentAuditQuery = useQuery({
    queryKey: adminTeamQueryKeys.auditLogs({ page: 1, limit: 5 }),
    queryFn: () => listAdminAuditLogs({ page: 1, limit: 5 }),
  });

  const members = useMemo(() => teamQuery.data ?? [], [teamQuery.data]);
  const activeSuperadminCount = useMemo(
    () => members.filter((m) => m.role === USER_ROLE.SUPERADMIN && m.isActive).length,
    [members]
  );

  const [feedback, setFeedback] = useState<SectionFeedback | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [invitePhone, setInvitePhone] = useState('');
  const [inviteRole, setInviteRole] = useState<StaffRoleValue>(USER_ROLE.ADMIN);
  const [inviting, setInviting] = useState(false);
  const [inviteError, setInviteError] = useState<{ message: string; details?: string[] } | null>(
    null
  );

  const [resendingUuid, setResendingUuid] = useState<string | null>(null);
  const [statusTarget, setStatusTarget] = useState<{
    member: TeamMemberDto;
    nextActive: boolean;
  } | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [roleTarget, setRoleTarget] = useState<{
    member: TeamMemberDto;
    nextRole: StaffRoleValue;
  } | null>(null);
  const [updatingRole, setUpdatingRole] = useState(false);

  function refreshTeamAndLogs() {
    void queryClient.invalidateQueries({ queryKey: adminTeamQueryKeys.members });
    void queryClient.invalidateQueries({ queryKey: ['admin', 'audit-logs'] });
  }

  function openInviteModal() {
    setInviteName('');
    setInviteEmail('');
    setInvitePhone('');
    setInviteRole(USER_ROLE.ADMIN);
    setInviteError(null);
    setInviteOpen(true);
  }

  async function handleInviteSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setInviteError(null);

    const trimmedName = inviteName.trim();
    const trimmedEmail = inviteEmail.trim().toLowerCase();
    const trimmedPhone = invitePhone.trim();

    if (trimmedName.length < 2) {
      setInviteError({
        message: pick(
          'Nama lengkap minimal 2 karakter.',
          'Full name must be at least 2 characters.'
        ),
      });
      return;
    }

    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setInviteError({
        message: pick('Format email kerja tidak valid.', 'Please enter a valid work email.'),
      });
      return;
    }

    setInviting(true);
    try {
      const invited = await inviteStaffMember({
        fullName: trimmedName,
        email: trimmedEmail,
        phone: trimmedPhone ? trimmedPhone : null,
        role: inviteRole,
      });
      setInviteOpen(false);
      refreshTeamAndLogs();
      const msg = pick(
        `Undangan staf berhasil dikirim ke ${invited.email}.`,
        `Staff invitation sent to ${invited.email}.`
      );
      toast(msg, 'ok');
      setFeedback({ variant: 'success', message: msg });
    } catch (err: unknown) {
      const parsed = extractApiError(
        err,
        pick('Gagal mengirim undangan staf.', 'Failed to invite staff member.')
      );
      setInviteError({ message: parsed.message, details: parsed.details });
    } finally {
      setInviting(false);
    }
  }

  async function handleResendInvite(member: TeamMemberDto) {
    setResendingUuid(member.userUuid);
    setFeedback(null);
    try {
      await resendStaffInvite(member.userUuid);
      refreshTeamAndLogs();
      const msg = pick(
        `Tautan aktivasi baru telah dikirim ke ${member.email}.`,
        `A fresh activation link has been sent to ${member.email}.`
      );
      toast(msg, 'ok');
      setFeedback({ variant: 'success', message: msg });
    } catch (err: unknown) {
      const parsed = extractApiError(
        err,
        pick('Gagal mengirim ulang undangan.', 'Failed to resend invitation.')
      );
      setFeedback({ variant: 'error', message: parsed.message, details: parsed.details });
    } finally {
      setResendingUuid(null);
    }
  }

  async function handleConfirmStatusChange() {
    if (!statusTarget) return;
    setUpdatingStatus(true);
    setFeedback(null);
    try {
      const updated = await setTeamMemberStatus({
        userUuid: statusTarget.member.userUuid,
        isActive: statusTarget.nextActive,
      });
      refreshTeamAndLogs();
      const msg = statusTarget.nextActive
        ? pick(
            `Akses tim untuk ${updated.fullName} telah diaktifkan kembali.`,
            `Team access for ${updated.fullName} has been reactivated.`
          )
        : pick(
            `Akses tim ${updated.fullName} dinonaktifkan dan sesi aktifnya langsung dicabut.`,
            `Team access for ${updated.fullName} has been deactivated and active sessions revoked.`
          );
      toast(msg, 'ok');
      setFeedback({ variant: 'success', message: msg });
      setStatusTarget(null);
    } catch (err: unknown) {
      const parsed = extractApiError(
        err,
        pick('Gagal mengubah status anggota tim.', 'Failed to update team member status.')
      );
      setStatusTarget(null);
      setFeedback({ variant: 'error', message: parsed.message, details: parsed.details });
    } finally {
      setUpdatingStatus(false);
    }
  }

  async function handleConfirmRoleChange() {
    if (!roleTarget) return;
    setUpdatingRole(true);
    setFeedback(null);
    try {
      const updated = await changeTeamMemberRole({
        userUuid: roleTarget.member.userUuid,
        role: roleTarget.nextRole,
      });
      refreshTeamAndLogs();
      const msg = pick(
        `Role ${updated.fullName} diubah menjadi ${updated.role}. Sesi login aktifnya dicabut agar izin baru berlaku.`,
        `Role of ${updated.fullName} changed to ${updated.role}. Active sessions were revoked so new permissions apply.`
      );
      toast(msg, 'ok');
      setFeedback({ variant: 'success', message: msg });
      setRoleTarget(null);
    } catch (err: unknown) {
      const parsed = extractApiError(
        err,
        pick('Gagal mengubah role anggota tim.', 'Failed to change team member role.')
      );
      setRoleTarget(null);
      setFeedback({ variant: 'error', message: parsed.message, details: parsed.details });
    } finally {
      setUpdatingRole(false);
    }
  }

  function resolveStatusLabel(status: TeamMemberStatus): string {
    if (status === TEAM_MEMBER_STATUS.ACTIVE) return t('account.teamStatusActive');
    if (status === TEAM_MEMBER_STATUS.PENDING_ACTIVATION) return t('account.teamStatusPending');
    return t('account.teamStatusInactive');
  }

  return (
    <div className="space-y-10">
      {/* Seksi 1 — Daftar Anggota Tim */}
      <section>
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg font-semibold text-ink">
                {t('account.teamTitle')}
              </h2>
              <span className="rounded-[2px] border border-ink bg-ink px-2 py-0.5 font-sans text-[10px] font-semibold uppercase tracking-[0.08em] text-bone">
                {t('account.teamRoleBadge')}
              </span>
              <span className="rounded-[2px] border border-line bg-surface px-2 py-0.5 font-sans text-[11px] font-semibold text-ink tabular-nums">
                {members.length}
              </span>
            </div>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted">
              {t('account.teamSubtitle')}
            </p>
          </div>

          <Button
            type="button"
            variant="primary"
            onClick={openInviteModal}
            className="w-full sm:w-auto"
          >
            <Plus size={15} strokeWidth={1.5} aria-hidden="true" />
            <span>{t('account.teamInviteButton')}</span>
          </Button>
        </div>

        {feedback ? (
          <div className="mt-4">
            <AdminFeedbackBanner
              variant={feedback.variant}
              message={feedback.message}
              details={feedback.details}
              onDismiss={() => setFeedback(null)}
            />
          </div>
        ) : null}

        {teamQuery.isLoading ? (
          <div className="mt-5 grid gap-3">
            <CardSkeleton />
            <CardSkeleton />
          </div>
        ) : teamQuery.isError ? (
          <div className="mt-5">
            <AdminFeedbackBanner
              variant="error"
              message={
                extractApiError(
                  teamQuery.error,
                  pick('Gagal memuat daftar tim.', 'Failed to load team list.')
                ).message
              }
            />
          </div>
        ) : members.length === 0 ? (
          <div className="mt-5">
            <EmptyState
              eyebrow={t('account.tabTeam')}
              title={t('account.teamEmptyTitle')}
              description={t('account.teamEmptyBody')}
            />
          </div>
        ) : (
          <div className="mt-2 divide-y divide-line border-b border-line">
            {members.map((member) => {
              const isSelf = member.userUuid === user?.userUuid;
              const isLastSuperadmin =
                member.role === USER_ROLE.SUPERADMIN &&
                member.isActive &&
                activeSuperadminCount <= 1;
              const canToggleStatus = !isSelf && !isLastSuperadmin;
              const nextRole: StaffRoleValue =
                member.role === USER_ROLE.SUPERADMIN ? USER_ROLE.ADMIN : USER_ROLE.SUPERADMIN;
              const canResend = member.isActive && !member.emailVerifiedAt;

              return (
                <div
                  key={member.userUuid}
                  className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-display text-sm font-semibold text-ink">
                        {member.fullName}
                      </p>
                      <span
                        className={`rounded-[2px] border px-2 py-0.5 font-sans text-[10px] font-semibold uppercase tracking-[0.06em] ${
                          member.role === USER_ROLE.SUPERADMIN
                            ? 'border-ink bg-ink text-bone'
                            : 'border-line bg-parchment text-ink'
                        }`}
                      >
                        {member.role === USER_ROLE.SUPERADMIN
                          ? t('account.teamRoleBadge')
                          : t('account.staffRoleBadge')}
                      </span>
                      <span
                        className={`rounded-[2px] border px-2 py-0.5 font-sans text-[10px] font-semibold uppercase tracking-[0.06em] ${getStatusBadgeClass(
                          member.status
                        )}`}
                      >
                        {resolveStatusLabel(member.status)}
                      </span>
                      {isSelf ? (
                        <span className="font-sans text-[11px] font-medium text-muted">
                          {pick('(Akun Anda)', '(Your Account)')}
                        </span>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-sans text-xs text-ink-muted">
                      <span>{member.email}</span>
                      {member.phone ? (
                        <span className="tabular-nums">{formatWhatsApp(member.phone)}</span>
                      ) : null}
                      {member.invitedByName ? (
                        <span>{t('account.teamInvitedBy', { name: member.invitedByName })}</span>
                      ) : null}
                    </div>

                    <p className="font-sans text-[11px] text-muted tabular-nums">
                      {member.lastLoginAt
                        ? pick(
                            `Login terakhir: ${formatWibDateTime(member.lastLoginAt)}`,
                            `Last sign-in: ${formatWibDateTime(member.lastLoginAt)}`
                          )
                        : pick(
                            `Dibuat: ${formatWibDateTime(member.createdAt)}`,
                            `Created: ${formatWibDateTime(member.createdAt)}`
                          )}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    {canResend ? (
                      <IconTooltip
                        label={t('account.teamResendInvite')}
                        compact
                        onClick={() => void handleResendInvite(member)}
                        disabled={resendingUuid === member.userUuid}
                        className="h-11 w-11 border border-line bg-surface text-ink hover:border-ink hover:bg-parchment lg:h-9 lg:w-9"
                      >
                        <Mail size={15} strokeWidth={1.5} aria-hidden="true" />
                      </IconTooltip>
                    ) : null}

                    {isLastSuperadmin ? (
                      <span
                        title={pick(
                          'Superadmin aktif terakhir tidak dapat diturunkan role-nya',
                          'The last active Superadmin cannot be demoted'
                        )}
                        aria-disabled="true"
                        className="inline-flex h-11 w-11 items-center justify-center rounded-[2px] border border-line/70 bg-parchment text-muted opacity-60 lg:h-9 lg:w-9"
                      >
                        <UserCog size={15} strokeWidth={1.5} aria-hidden="true" />
                      </span>
                    ) : (
                      <IconTooltip
                        label={
                          nextRole === USER_ROLE.SUPERADMIN
                            ? pick('Jadikan Superadmin', 'Make Superadmin')
                            : pick('Turunkan ke Admin', 'Demote to Admin')
                        }
                        compact
                        tooltipAlign="right"
                        onClick={() => setRoleTarget({ member, nextRole })}
                        className="h-11 w-11 border border-line bg-surface text-ink hover:border-ink hover:bg-parchment lg:h-9 lg:w-9"
                      >
                        <UserCog size={15} strokeWidth={1.5} aria-hidden="true" />
                      </IconTooltip>
                    )}

                    {canToggleStatus ? (
                      <IconTooltip
                        label={
                          member.isActive
                            ? t('account.teamDeactivateAccess')
                            : t('account.teamReactivateAccess')
                        }
                        compact
                        tooltipAlign="right"
                        onClick={() => setStatusTarget({ member, nextActive: !member.isActive })}
                        className={`h-11 w-11 border border-line bg-surface lg:h-9 lg:w-9 ${
                          member.isActive
                            ? 'text-ink hover:border-crimson hover:bg-crimson-soft hover:text-crimson'
                            : 'text-ink hover:border-emerald-700 hover:bg-emerald-50 hover:text-emerald-800'
                        }`}
                      >
                        {member.isActive ? (
                          <UserX size={15} strokeWidth={1.5} aria-hidden="true" />
                        ) : (
                          <UserCheck size={15} strokeWidth={1.5} aria-hidden="true" />
                        )}
                      </IconTooltip>
                    ) : (
                      <span
                        title={
                          isSelf
                            ? pick(
                                'Tidak dapat menonaktifkan akun sendiri',
                                'Cannot deactivate self'
                              )
                            : pick(
                                'Superadmin aktif terakhir dilindungi',
                                'Last active Superadmin is protected'
                              )
                        }
                        className="inline-flex h-11 w-11 items-center justify-center rounded-[2px] border border-line/70 bg-parchment text-muted lg:h-9 lg:w-9"
                      >
                        <ShieldCheck size={15} strokeWidth={1.5} aria-hidden="true" />
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Seksi 2 — Pratinjau Audit Log Terbaru */}
      <section className="border-t border-line pt-8">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
          <div>
            <h2 className="font-display text-base font-semibold text-ink">
              {t('account.teamRecentLogsTitle')}
            </h2>
            <p className="mt-1 text-xs text-muted">
              {pick(
                'Rekam jejak terbaru undangan tim, status staf, perubahan rekening bank, dan pengaturan sistem.',
                'Latest trail of staff invitations, access changes, bank accounts, and system settings.'
              )}
            </p>
          </div>
          <Link to="/admin/audit">
            <Button type="button" variant="secondary" size="sm">
              <span>{t('account.teamViewAllLogs')}</span>
              <ArrowUpRight size={14} strokeWidth={1.5} aria-hidden="true" />
            </Button>
          </Link>
        </div>

        {recentAuditQuery.isLoading ? (
          <div className="mt-4">
            <CardSkeleton />
          </div>
        ) : (recentAuditQuery.data?.items.length ?? 0) === 0 ? (
          <p className="py-6 text-xs text-muted">
            {pick('Belum ada aktivitas tercatat.', 'No recorded activities yet.')}
          </p>
        ) : (
          <div className="divide-y divide-line border-b border-line">
            {recentAuditQuery.data!.items.map((log) => (
              <div
                key={log.uuid}
                className="flex flex-col gap-1.5 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium text-ink">{log.summary}</p>
                  <p className="mt-0.5 font-sans text-[11px] text-muted">
                    {log.actorEmail} · {log.action}
                  </p>
                </div>
                <span className="shrink-0 font-sans text-[11px] text-muted tabular-nums">
                  {formatWibDateTime(log.createdAt)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Modal Undang Karyawan */}
      <Modal
        open={inviteOpen}
        onClose={() => {
          if (!inviting) setInviteOpen(false);
        }}
        title={t('account.teamInviteModalTitle')}
        size="md"
      >
        <form onSubmit={(event) => void handleInviteSubmit(event)} className="space-y-4" noValidate>
          <p className="rounded-[2px] border border-line bg-parchment px-3.5 py-2.5 text-xs leading-relaxed text-ink-muted">
            {t('account.teamInviteModalNote')}
          </p>

          {inviteError ? (
            <AdminFeedbackBanner
              variant="error"
              message={inviteError.message}
              details={inviteError.details}
            />
          ) : null}

          <div>
            <label htmlFor="invite-fullname" className="block text-xs font-semibold text-ink">
              {t('account.fullName')}
            </label>
            <input
              id="invite-fullname"
              type="text"
              required
              value={inviteName}
              onChange={(event) => setInviteName(event.target.value)}
              placeholder={pick('Contoh: Raka Pratama', 'e.g. Raka Pratama')}
              className="input-sharp mt-1.5 text-base lg:text-sm"
              disabled={inviting}
            />
          </div>

          <div>
            <label htmlFor="invite-email" className="block text-xs font-semibold text-ink">
              {pick('Email Kerja', 'Work Email')}
            </label>
            <input
              id="invite-email"
              type="email"
              required
              value={inviteEmail}
              onChange={(event) => setInviteEmail(event.target.value)}
              placeholder="staf@yngapparel.web.id"
              className="input-sharp mt-1.5 text-base lg:text-sm"
              disabled={inviting}
            />
          </div>

          <div>
            <label htmlFor="invite-role" className="block text-xs font-semibold text-ink">
              Role
            </label>
            <select
              id="invite-role"
              value={inviteRole}
              onChange={(event) =>
                setInviteRole(
                  event.target.value === USER_ROLE.SUPERADMIN
                    ? USER_ROLE.SUPERADMIN
                    : USER_ROLE.ADMIN
                )
              }
              className="input-sharp mt-1.5 min-h-[44px] text-base lg:min-h-0 lg:text-sm"
              disabled={inviting}
            >
              <option value={USER_ROLE.ADMIN}>Admin</option>
              <option value={USER_ROLE.SUPERADMIN}>Superadmin</option>
            </select>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">
              {inviteRole === USER_ROLE.SUPERADMIN
                ? pick(
                    'Superadmin punya akses penuh: mengelola tim, rekening, pengaturan, dan audit log.',
                    'Superadmin has full access: team, bank accounts, settings, and audit logs.'
                  )
                : pick(
                    'Admin mengelola pesanan dan katalog, tanpa akses tim, rekening, dan pengaturan.',
                    'Admin manages orders and catalog, without team, bank account, or settings access.'
                  )}
            </p>
          </div>

          <PhoneInput
            id="invite-phone"
            label={t('account.whatsapp')}
            optionalLabel={t('account.optional')}
            value={invitePhone}
            onChange={setInvitePhone}
            disabled={inviting}
          />

          <div className="flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="secondary"
              disabled={inviting}
              onClick={() => setInviteOpen(false)}
            >
              {t('account.cancel')}
            </Button>
            <Button type="submit" variant="primary" loading={inviting}>
              {inviting
                ? pick('Mengirim Undangan...', 'Sending Invite...')
                : t('account.teamInviteButton')}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Konfirmasi Aktivasi / Nonaktifkan Akses */}
      <Modal
        open={Boolean(statusTarget)}
        onClose={() => {
          if (!updatingStatus) setStatusTarget(null);
        }}
        title={
          statusTarget?.nextActive
            ? pick('Aktifkan Kembali Akses Staf', 'Reactivate Staff Access')
            : pick('Nonaktifkan Akses Staf', 'Deactivate Staff Access')
        }
        size="sm"
      >
        {statusTarget ? (
          <div className="space-y-4">
            <p className="text-sm leading-relaxed text-ink-muted">
              {statusTarget.nextActive
                ? pick(
                    `Akun "${statusTarget.member.fullName}" (${statusTarget.member.email}) akan diaktifkan kembali sehingga dapat masuk ke Ruang Produksi.`,
                    `Account "${statusTarget.member.fullName}" (${statusTarget.member.email}) will be reactivated and allowed to sign back into Production Studio.`
                  )
                : pick(
                    `Akses "${statusTarget.member.fullName}" (${statusTarget.member.email}) akan langsung dihentikan dan seluruh sesi login yang sedang berjalan dicabut seketika.`,
                    `Access for "${statusTarget.member.fullName}" (${statusTarget.member.email}) will be stopped immediately and all active sessions revoked.`
                  )}
            </p>
            <div className="flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="secondary"
                disabled={updatingStatus}
                onClick={() => setStatusTarget(null)}
              >
                {t('account.cancel')}
              </Button>
              <Button
                type="button"
                variant={statusTarget.nextActive ? 'primary' : 'danger'}
                loading={updatingStatus}
                onClick={() => void handleConfirmStatusChange()}
              >
                {statusTarget.nextActive
                  ? t('account.teamReactivateAccess')
                  : t('account.teamDeactivateAccess')}
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Modal Konfirmasi Ubah Role */}
      <Modal
        open={Boolean(roleTarget)}
        onClose={() => {
          if (!updatingRole) setRoleTarget(null);
        }}
        title={pick('Ubah Role Anggota Tim', 'Change Team Member Role')}
        size="sm"
      >
        {roleTarget ? (
          <div className="space-y-4">
            <p className="text-sm leading-relaxed text-ink-muted">
              {pick(
                `Role "${roleTarget.member.fullName}" (${roleTarget.member.email}) akan diubah dari ${roleTarget.member.role} menjadi ${roleTarget.nextRole}. Seluruh sesi login aktifnya dicabut agar izin baru berlaku.`,
                `Role of "${roleTarget.member.fullName}" (${roleTarget.member.email}) will change from ${roleTarget.member.role} to ${roleTarget.nextRole}. All active sessions will be revoked so new permissions apply.`
              )}
            </p>
            <div className="flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="secondary"
                disabled={updatingRole}
                onClick={() => setRoleTarget(null)}
              >
                {t('account.cancel')}
              </Button>
              <Button
                type="button"
                variant={roleTarget.nextRole === USER_ROLE.SUPERADMIN ? 'primary' : 'danger'}
                loading={updatingRole}
                onClick={() => void handleConfirmRoleChange()}
              >
                {pick('Ya, Ubah Role', 'Yes, Change Role')}
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

export const TeamManagementPanel = AccountTeamTab;
