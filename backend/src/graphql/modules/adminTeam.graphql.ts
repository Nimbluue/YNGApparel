import type { AdminAuditLogListResponseDto, TeamMemberDto } from '@yng/shared';
import adminTeamService, { type AdminTeamService } from '../../services/adminTeamService.js';
import auditLogService, { type AuditLogService } from '../../services/auditLogService.js';
import type { AuthenticatedUser } from '../../types/auth.js';
import { requireGraphQLSuperadmin, type GraphQLContext } from '../context.js';

export const adminTeamTypeDefs = `#graphql
  enum TeamMemberStatus {
    ACTIVE
    PENDING_ACTIVATION
    INACTIVE
  }

  type TeamMember {
    userUuid: String!
    fullName: String!
    email: String!
    phone: String
    role: UserRole!
    status: TeamMemberStatus!
    isActive: Boolean!
    emailVerifiedAt: String
    invitedByEmail: String
    invitedByName: String
    deactivatedAt: String
    lastLoginAt: String
    createdAt: String!
  }

  type AdminAuditLog {
    uuid: String!
    actorEmail: String!
    actorName: String
    actorRole: String!
    action: String!
    targetType: String!
    targetId: String
    summary: String!
    metadata: JSONObject!
    ipAddress: String
    createdAt: String!
  }

  type AdminAuditLogListResponse {
    items: [AdminAuditLog!]!
    meta: PaginationMeta!
  }

  input InviteStaffMemberInput {
    fullName: String!
    email: String!
    phone: String
    role: String
  }

  input ChangeTeamMemberRoleInput {
    userUuid: String!
    role: String!
  }

  input SetTeamMemberStatusInput {
    userUuid: String!
    isActive: Boolean!
  }

  input AdminAuditLogFilterInput {
    action: String
    search: String
    page: Int
    limit: Int
  }

  extend type Query {
    teamMembers: [TeamMember!]!
    adminAuditLogs(filter: AdminAuditLogFilterInput): AdminAuditLogListResponse!
  }

  extend type Mutation {
    inviteStaffMember(input: InviteStaffMemberInput!): TeamMember!
    setTeamMemberStatus(input: SetTeamMemberStatusInput!): TeamMember!
    resendStaffInvite(userUuid: String!): TeamMember!
    changeAdminTeamMemberRole(userUuid: String!, role: String!): TeamMember!
  }
`;

function requireSuperadminAndNoStore(ctx: GraphQLContext): AuthenticatedUser {
  const superadmin = requireGraphQLSuperadmin(ctx);
  ctx.res.setHeader('Cache-Control', 'no-store');
  return superadmin;
}

export function createAdminTeamResolvers(
  teamService: AdminTeamService = adminTeamService,
  auditService: AuditLogService = auditLogService
) {
  return {
    Query: {
      teamMembers: async (
        _parent: unknown,
        _args: unknown,
        ctx: GraphQLContext
      ): Promise<TeamMemberDto[]> => {
        requireSuperadminAndNoStore(ctx);
        return teamService.listTeamMembers();
      },

      adminAuditLogs: async (
        _parent: unknown,
        args: { filter?: unknown },
        ctx: GraphQLContext
      ): Promise<AdminAuditLogListResponseDto> => {
        requireSuperadminAndNoStore(ctx);
        return auditService.listLogs(args.filter ?? {});
      },
    },

    Mutation: {
      inviteStaffMember: async (
        _parent: unknown,
        args: { input: unknown },
        ctx: GraphQLContext
      ): Promise<TeamMemberDto> => {
        const superadmin = requireSuperadminAndNoStore(ctx);
        return teamService.inviteStaffMember({
          actor: superadmin,
          input: args.input,
          ipAddress: ctx.req.ip ?? null,
        });
      },

      setTeamMemberStatus: async (
        _parent: unknown,
        args: { input: unknown },
        ctx: GraphQLContext
      ): Promise<TeamMemberDto> => {
        const superadmin = requireSuperadminAndNoStore(ctx);
        return teamService.setTeamMemberStatus({
          actor: superadmin,
          input: args.input,
          ipAddress: ctx.req.ip ?? null,
        });
      },

      resendStaffInvite: async (
        _parent: unknown,
        args: { userUuid: string },
        ctx: GraphQLContext
      ): Promise<TeamMemberDto> => {
        const superadmin = requireSuperadminAndNoStore(ctx);
        return teamService.resendStaffInvite({
          actor: superadmin,
          userUuid: args.userUuid,
          ipAddress: ctx.req.ip ?? null,
        });
      },

      changeAdminTeamMemberRole: async (
        _parent: unknown,
        args: { userUuid: string; role: string },
        ctx: GraphQLContext
      ): Promise<TeamMemberDto> => {
        const superadmin = requireSuperadminAndNoStore(ctx);
        return teamService.changeMemberRole({
          actor: superadmin,
          input: { userUuid: args.userUuid, role: args.role },
          ipAddress: ctx.req.ip ?? null,
        });
      },
    },
  };
}
