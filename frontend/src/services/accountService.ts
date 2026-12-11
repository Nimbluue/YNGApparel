import type {
  AuthUserDto,
  CreateUserAddressDto,
  DeactivateAccountRequestDto,
  UpdateProfileRequestDto,
  UpdateUserAddressDto,
  UserAddressDto,
} from '@yng/shared';
import { graphqlRequest } from './graphqlClient';

const USER_ADDRESS_FIELDS = `
  addressUuid
  label
  recipientName
  recipientWhatsapp
  provinceName
  cityName
  districtName
  postalCode
  fullAddress
  isDefault
  createdAt
  updatedAt
`;

const AUTH_USER_FIELDS = `
  userUuid
  fullName
  email
  whatsapp
  role
  hasLocalPassword
  googleLinked
`;

const UPDATE_PROFILE_MUTATION = `
  mutation UpdateProfile($input: UpdateProfileInput!) {
    updateProfile(input: $input) {
      ${AUTH_USER_FIELDS}
    }
  }
`;

const DEACTIVATE_ACCOUNT_MUTATION = `
  mutation DeactivateMyAccount($input: DeactivateAccountInput!) {
    deactivateMyAccount(input: $input)
  }
`;

const MY_ADDRESSES_QUERY = `
  query MyAddresses {
    myAddresses {
      ${USER_ADDRESS_FIELDS}
    }
  }
`;

const CREATE_ADDRESS_MUTATION = `
  mutation CreateAddress($input: CreateUserAddressInput!) {
    createAddress(input: $input) {
      ${USER_ADDRESS_FIELDS}
    }
  }
`;

const UPDATE_ADDRESS_MUTATION = `
  mutation UpdateAddress($addressUuid: String!, $input: UpdateUserAddressInput!) {
    updateAddress(addressUuid: $addressUuid, input: $input) {
      ${USER_ADDRESS_FIELDS}
    }
  }
`;

const DELETE_ADDRESS_MUTATION = `
  mutation DeleteAddress($addressUuid: String!) {
    deleteAddress(addressUuid: $addressUuid)
  }
`;

export async function updateProfile(payload: UpdateProfileRequestDto): Promise<AuthUserDto> {
  const data = await graphqlRequest<
    { updateProfile: AuthUserDto },
    { input: UpdateProfileRequestDto }
  >({
    operationName: 'UpdateProfile',
    query: UPDATE_PROFILE_MUTATION,
    variables: { input: payload },
  });
  return data.updateProfile;
}

export async function deactivateAccount(payload: DeactivateAccountRequestDto): Promise<void> {
  await graphqlRequest<{ deactivateMyAccount: boolean }, { input: DeactivateAccountRequestDto }>({
    operationName: 'DeactivateMyAccount',
    query: DEACTIVATE_ACCOUNT_MUTATION,
    variables: { input: payload },
  });
}

export const deactivateMyAccount = deactivateAccount;

export async function listAddresses(): Promise<UserAddressDto[]> {
  const data = await graphqlRequest<{ myAddresses: UserAddressDto[] }>({
    operationName: 'MyAddresses',
    query: MY_ADDRESSES_QUERY,
  });
  return data.myAddresses;
}

export async function createAddress(payload: CreateUserAddressDto): Promise<UserAddressDto> {
  const data = await graphqlRequest<
    { createAddress: UserAddressDto },
    { input: CreateUserAddressDto }
  >({
    operationName: 'CreateAddress',
    query: CREATE_ADDRESS_MUTATION,
    variables: { input: payload },
  });
  return data.createAddress;
}

export async function updateAddress(
  addressUuid: string,
  payload: UpdateUserAddressDto
): Promise<UserAddressDto> {
  const data = await graphqlRequest<
    { updateAddress: UserAddressDto },
    { addressUuid: string; input: UpdateUserAddressDto }
  >({
    operationName: 'UpdateAddress',
    query: UPDATE_ADDRESS_MUTATION,
    variables: { addressUuid, input: payload },
  });
  return data.updateAddress;
}

export async function deleteAddress(addressUuid: string): Promise<void> {
  await graphqlRequest<{ deleteAddress: boolean }, { addressUuid: string }>({
    operationName: 'DeleteAddress',
    query: DELETE_ADDRESS_MUTATION,
    variables: { addressUuid },
  });
}
