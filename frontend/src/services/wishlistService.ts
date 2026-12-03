import type { ToggleWishlistRequestDto, WishlistItemDto } from '@yng/shared';
import { graphqlRequest } from './graphqlClient';

export const wishlistQueryKeys = {
  list: ['wishlist'] as const,
};

const WISHLIST_ITEM_FIELDS = `
  garmentModelId
  slug
  name
  description
  basePrice
  imageUrl
  fabrics {
    id
    code
    name
    additionalPrice
  }
  createdAt
`;

const MY_WISHLIST_QUERY = `
  query MyWishlist {
    myWishlist {
      items {
        ${WISHLIST_ITEM_FIELDS}
      }
    }
  }
`;

const ADD_WISHLIST_ITEM_MUTATION = `
  mutation AddWishlistItem($modelSlug: String, $garmentModelId: SafeInt) {
    addWishlistItem(modelSlug: $modelSlug, garmentModelId: $garmentModelId) {
      items {
        ${WISHLIST_ITEM_FIELDS}
      }
    }
  }
`;

const REMOVE_WISHLIST_ITEM_MUTATION = `
  mutation RemoveWishlistItem($modelSlug: String!) {
    removeWishlistItem(modelSlug: $modelSlug) {
      items {
        ${WISHLIST_ITEM_FIELDS}
      }
    }
  }
`;

const MERGE_WISHLIST_MUTATION = `
  mutation MergeWishlist($modelSlugs: [String!]!) {
    mergeWishlist(modelSlugs: $modelSlugs) {
      items {
        ${WISHLIST_ITEM_FIELDS}
      }
    }
  }
`;

export async function getWishlist(): Promise<WishlistItemDto[]> {
  const data = await graphqlRequest<{ myWishlist: { items: WishlistItemDto[] } }>({
    operationName: 'MyWishlist',
    query: MY_WISHLIST_QUERY,
  });
  return data.myWishlist.items;
}

export async function addWishlistItem(
  payload: ToggleWishlistRequestDto
): Promise<WishlistItemDto[]> {
  const data = await graphqlRequest<
    { addWishlistItem: { items: WishlistItemDto[] } },
    { modelSlug?: string; garmentModelId?: number }
  >({
    operationName: 'AddWishlistItem',
    query: ADD_WISHLIST_ITEM_MUTATION,
    variables: {
      ...(payload.modelSlug !== undefined ? { modelSlug: payload.modelSlug } : {}),
      ...(payload.garmentModelId !== undefined ? { garmentModelId: payload.garmentModelId } : {}),
    },
  });
  return data.addWishlistItem.items;
}

export async function removeWishlistItem(modelSlug: string): Promise<WishlistItemDto[]> {
  const data = await graphqlRequest<
    { removeWishlistItem: { items: WishlistItemDto[] } },
    { modelSlug: string }
  >({
    operationName: 'RemoveWishlistItem',
    query: REMOVE_WISHLIST_ITEM_MUTATION,
    variables: { modelSlug },
  });
  return data.removeWishlistItem.items;
}

export async function mergeGuestWishlist(modelSlugs: string[]): Promise<WishlistItemDto[]> {
  const data = await graphqlRequest<
    { mergeWishlist: { items: WishlistItemDto[] } },
    { modelSlugs: string[] }
  >({
    operationName: 'MergeWishlist',
    query: MERGE_WISHLIST_MUTATION,
    variables: { modelSlugs },
  });
  return data.mergeWishlist.items;
}
