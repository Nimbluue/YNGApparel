import type {
  AuthUserDto,
  ChangePasswordRequestDto,
  DeactivateAccountRequestDto,
  GoogleLoginRequestDto,
  LoginRequestDto,
  PublicAuthConfigDto,
  RegisterRequestDto,
  RegisterResponseDto,
  RequestPasswordResetRequestDto,
  RequestPasswordResetResponseDto,
  ResendRegistrationOtpRequestDto,
  ResendRegistrationOtpResponseDto,
  ResetPasswordRequestDto,
  ResetPasswordResponseDto,
  VerifyRegistrationOtpRequestDto,
} from '@yng/shared';
import { graphqlRequest } from './graphqlClient';

const AUTH_USER_FIELDS = `
  userUuid
  fullName
  email
  whatsapp
  role
  hasLocalPassword
  googleLinked
`;

const PUBLIC_AUTH_CONFIG_QUERY = `
  query PublicAuthConfig {
    publicAuthConfig {
      googleEnabled
      googleClientId
      turnstileEnabled
      turnstileSiteKey
    }
  }
`;

let cachedPublicAuthConfig: PublicAuthConfigDto | null = null;
let inFlightPublicAuthConfig: Promise<PublicAuthConfigDto> | null = null;

const ME_QUERY = `
  query Me {
    me {
      ${AUTH_USER_FIELDS}
    }
  }
`;

const LOGIN_MUTATION = `
  mutation Login($input: LoginInput!) {
    login(input: $input) {
      message
      user {
        ${AUTH_USER_FIELDS}
      }
    }
  }
`;

const LOGIN_WITH_GOOGLE_MUTATION = `
  mutation LoginWithGoogle($input: GoogleLoginInput!) {
    loginWithGoogle(input: $input) {
      message
      user {
        ${AUTH_USER_FIELDS}
      }
    }
  }
`;

const DEACTIVATE_MY_ACCOUNT_MUTATION = `
  mutation DeactivateMyAccount($input: DeactivateAccountInput!) {
    deactivateMyAccount(input: $input)
  }
`;

const REGISTER_MUTATION = `
  mutation Register($input: RegisterInput!) {
    register(input: $input) {
      requiresVerification
      email
      cooldownSeconds
      expiresInSeconds
      message
      user {
        ${AUTH_USER_FIELDS}
      }
    }
  }
`;

const VERIFY_REGISTRATION_OTP_MUTATION = `
  mutation VerifyRegistrationOtp($input: VerifyRegistrationOtpInput!) {
    verifyRegistrationOtp(input: $input) {
      message
      user {
        ${AUTH_USER_FIELDS}
      }
    }
  }
`;

const RESEND_REGISTRATION_OTP_MUTATION = `
  mutation ResendRegistrationOtp($input: ResendRegistrationOtpInput!) {
    resendRegistrationOtp(input: $input) {
      message
      email
      cooldownSeconds
      expiresInSeconds
    }
  }
`;

const LOGOUT_MUTATION = `
  mutation Logout {
    logout
  }
`;

const CHANGE_PASSWORD_MUTATION = `
  mutation ChangePassword($input: ChangePasswordInput!) {
    changePassword(input: $input) {
      message
      user {
        ${AUTH_USER_FIELDS}
      }
    }
  }
`;

const REQUEST_PASSWORD_RESET_MUTATION = `
  mutation RequestPasswordReset($input: RequestPasswordResetInput!) {
    requestPasswordReset(input: $input) {
      message
    }
  }
`;

const RESET_PASSWORD_MUTATION = `
  mutation ResetPassword($input: ResetPasswordInput!) {
    resetPassword(input: $input) {
      message
    }
  }
`;

export async function getPublicAuthConfig(): Promise<PublicAuthConfigDto> {
  if (cachedPublicAuthConfig) {
    return cachedPublicAuthConfig;
  }
  if (inFlightPublicAuthConfig) {
    return inFlightPublicAuthConfig;
  }

  inFlightPublicAuthConfig = graphqlRequest<{ publicAuthConfig: PublicAuthConfigDto }>({
    operationName: 'PublicAuthConfig',
    query: PUBLIC_AUTH_CONFIG_QUERY,
  })
    .then((data) => {
      cachedPublicAuthConfig = data.publicAuthConfig;
      return data.publicAuthConfig;
    })
    .catch(() => ({
      googleEnabled: false,
      googleClientId: null,
      turnstileEnabled: false,
      turnstileSiteKey: null,
    }))
    .finally(() => {
      inFlightPublicAuthConfig = null;
    });

  return inFlightPublicAuthConfig;
}

export async function getMe(): Promise<AuthUserDto | null> {
  const data = await graphqlRequest<{ me: AuthUserDto | null }>({
    operationName: 'Me',
    query: ME_QUERY,
  });
  return data.me ?? null;
}

export async function login(payload: LoginRequestDto): Promise<AuthUserDto> {
  const data = await graphqlRequest<
    { login: { user: AuthUserDto; message: string } },
    { input: LoginRequestDto }
  >({
    operationName: 'Login',
    query: LOGIN_MUTATION,
    variables: { input: payload },
  });
  return data.login.user;
}

export async function loginWithGoogle(payload: GoogleLoginRequestDto): Promise<AuthUserDto> {
  const data = await graphqlRequest<
    { loginWithGoogle: { user: AuthUserDto; message: string } },
    { input: GoogleLoginRequestDto }
  >({
    operationName: 'LoginWithGoogle',
    query: LOGIN_WITH_GOOGLE_MUTATION,
    variables: { input: payload },
  });
  return data.loginWithGoogle.user;
}

export async function deactivateMyAccount(payload: DeactivateAccountRequestDto): Promise<void> {
  await graphqlRequest<{ deactivateMyAccount: boolean }, { input: DeactivateAccountRequestDto }>({
    operationName: 'DeactivateMyAccount',
    query: DEACTIVATE_MY_ACCOUNT_MUTATION,
    variables: { input: payload },
  });
}

export async function register(payload: RegisterRequestDto): Promise<RegisterResponseDto> {
  const data = await graphqlRequest<
    { register: RegisterResponseDto },
    { input: RegisterRequestDto }
  >({
    operationName: 'Register',
    query: REGISTER_MUTATION,
    variables: { input: payload },
  });
  return data.register;
}

export async function verifyRegistrationOtp(
  payload: VerifyRegistrationOtpRequestDto
): Promise<AuthUserDto> {
  const data = await graphqlRequest<
    { verifyRegistrationOtp: { user: AuthUserDto; message: string } },
    { input: VerifyRegistrationOtpRequestDto }
  >({
    operationName: 'VerifyRegistrationOtp',
    query: VERIFY_REGISTRATION_OTP_MUTATION,
    variables: { input: payload },
  });
  return data.verifyRegistrationOtp.user;
}

export async function resendRegistrationOtp(
  payload: ResendRegistrationOtpRequestDto
): Promise<ResendRegistrationOtpResponseDto> {
  const data = await graphqlRequest<
    { resendRegistrationOtp: ResendRegistrationOtpResponseDto },
    { input: ResendRegistrationOtpRequestDto }
  >({
    operationName: 'ResendRegistrationOtp',
    query: RESEND_REGISTRATION_OTP_MUTATION,
    variables: { input: payload },
  });
  return data.resendRegistrationOtp;
}

export async function logout(): Promise<void> {
  await graphqlRequest<{ logout: boolean }>({
    operationName: 'Logout',
    query: LOGOUT_MUTATION,
  });
}

export async function changePassword(payload: ChangePasswordRequestDto): Promise<AuthUserDto> {
  const data = await graphqlRequest<
    { changePassword: { user: AuthUserDto; message: string } },
    { input: ChangePasswordRequestDto }
  >({
    operationName: 'ChangePassword',
    query: CHANGE_PASSWORD_MUTATION,
    variables: { input: payload },
  });
  return data.changePassword.user;
}

export async function requestPasswordReset(
  payload: RequestPasswordResetRequestDto
): Promise<RequestPasswordResetResponseDto> {
  const data = await graphqlRequest<
    { requestPasswordReset: RequestPasswordResetResponseDto },
    { input: RequestPasswordResetRequestDto }
  >({
    operationName: 'RequestPasswordReset',
    query: REQUEST_PASSWORD_RESET_MUTATION,
    variables: { input: payload },
  });
  return data.requestPasswordReset;
}

export async function resetPassword(
  payload: ResetPasswordRequestDto
): Promise<ResetPasswordResponseDto> {
  const data = await graphqlRequest<
    { resetPassword: ResetPasswordResponseDto },
    { input: ResetPasswordRequestDto }
  >({
    operationName: 'ResetPassword',
    query: RESET_PASSWORD_MUTATION,
    variables: { input: payload },
  });
  return data.resetPassword;
}
