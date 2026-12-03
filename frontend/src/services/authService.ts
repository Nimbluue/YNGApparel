import type {
  AuthUserDto,
  ChangePasswordRequestDto,
  LoginRequestDto,
  RegisterRequestDto,
} from '@yng/shared';
import { graphqlRequest } from './graphqlClient';

const AUTH_USER_FIELDS = `
  userUuid
  fullName
  email
  whatsapp
  role
`;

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

const REGISTER_MUTATION = `
  mutation Register($input: RegisterInput!) {
    register(input: $input) {
      message
      user {
        ${AUTH_USER_FIELDS}
      }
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

export async function register(payload: RegisterRequestDto): Promise<AuthUserDto> {
  const data = await graphqlRequest<
    { register: { user: AuthUserDto; message: string } },
    { input: RegisterRequestDto }
  >({
    operationName: 'Register',
    query: REGISTER_MUTATION,
    variables: { input: payload },
  });
  return data.register.user;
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
