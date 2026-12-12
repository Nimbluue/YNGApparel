import type {
  AdminAuditLogListResponseDto,
  ChangeTeamMemberRoleInputDto,
  InviteStaffMemberInputDto,
  SetTeamMemberStatusInputDto,
  TeamMemberDto,
} from '@yng/shared';
import { graphqlRequest } from './graphqlClient';

export const adminTeamQueryKeys = {
  members: ['admin', 'team-members'] as const,
  auditLogs: (filter: { action?: string; search?: string; page?: number; limit?: number }) =>
    ['admin', 'audit-logs', filter] as const,
};

const TEAM_MEMBER_FIELDS = `
  userUuid
  fullName
  email
  phone
  role
  status
  isActive
  emailVerifiedAt
  invitedByEmail
  invitedByName
  deactivatedAt
  lastLoginAt
  createdAt
`;

export async function listTeamMembers(): Promise<TeamMemberDto[]> {
  const data = await graphqlRequest<{ teamMembers: TeamMemberDto[] }>({
    operationName: 'TeamMembers',
    query: `
      query TeamMembers {
        teamMembers {
          ${TEAM_MEMBER_FIELDS}
        }
      }
    `,
  });
  return data.teamMembers;
}

export async function inviteStaffMember(input: InviteStaffMemberInputDto): Promise<TeamMemberDto> {
  const data = await graphqlRequest<{ inviteStaffMember: TeamMemberDto }>({
    operationName: 'InviteStaffMember',
    query: `
      mutation InviteStaffMember($input: InviteStaffMemberInput!) {
        inviteStaffMember(input: $input) {
          ${TEAM_MEMBER_FIELDS}
        }
      }
    `,
    variables: { input },
  });
  return data.inviteStaffMember;
}

export async function setTeamMemberStatus(
  input: SetTeamMemberStatusInputDto
): Promise<TeamMemberDto> {
  const data = await graphqlRequest<{ setTeamMemberStatus: TeamMemberDto }>({
    operationName: 'SetTeamMemberStatus',
    query: `
      mutation SetTeamMemberStatus($input: SetTeamMemberStatusInput!) {
        setTeamMemberStatus(input: $input) {
          ${TEAM_MEMBER_FIELDS}
        }
      }
    `,
    variables: { input },
  });
  return data.setTeamMemberStatus;
}

export async function resendStaffInvite(userUuid: string): Promise<TeamMemberDto> {
  const data = await graphqlRequest<{ resendStaffInvite: TeamMemberDto }>({
    operationName: 'ResendStaffInvite',
    query: `
      mutation ResendStaffInvite($userUuid: String!) {
        resendStaffInvite(userUuid: $userUuid) {
          ${TEAM_MEMBER_FIELDS}
        }
      }
    `,
    variables: { userUuid },
  });
  return data.resendStaffInvite;
}

export async function changeTeamMemberRole(
  input: ChangeTeamMemberRoleInputDto
): Promise<TeamMemberDto> {
  const data = await graphqlRequest<{ changeAdminTeamMemberRole: TeamMemberDto }>({
    operationName: 'ChangeAdminTeamMemberRole',
    query: `
      mutation ChangeAdminTeamMemberRole($userUuid: String!, $role: String!) {
        changeAdminTeamMemberRole(userUuid: $userUuid, role: $role) {
          ${TEAM_MEMBER_FIELDS}
        }
      }
    `,
    variables: { userUuid: input.userUuid, role: input.role },
  });
  return data.changeAdminTeamMemberRole;
}

export async function listAdminAuditLogs(
  filter: {
    action?: string;
    search?: string;
    page?: number;
    limit?: number;
  } = {}
): Promise<AdminAuditLogListResponseDto> {
  const data = await graphqlRequest<{ adminAuditLogs: AdminAuditLogListResponseDto }>({
    operationName: 'AdminAuditLogs',
    query: `
      query AdminAuditLogs($filter: AdminAuditLogFilterInput) {
        adminAuditLogs(filter: $filter) {
          items {
            uuid
            actorEmail
            actorName
            actorRole
            action
            targetType
            targetId
            summary
            metadata
            ipAddress
            createdAt
          }
          meta {
            page
            limit
            total
            totalPages
          }
        }
      }
    `,
    variables: { filter },
  });
  return data.adminAuditLogs;
}
