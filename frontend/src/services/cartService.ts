import type {
  ApiSuccessResponse,
  CartItemDto,
  CartListResponseDto,
  DesignUploadResultDto,
  UpsertCartItemRequestDto,
} from '@yng/shared';
import api from './api';
import { graphqlRequest } from './graphqlClient';

export const cartQueryKeys = {
  all: ['cart'] as const,
  items: ['cart', 'items'] as const,
};

const CART_ITEM_FIELDS = `
  cartItemUuid
  modelId
  fabricId
  configVersion
  config {
    isCustomColor
    fabricColorId
    colorName
    colorHex
    sizes {
      sizeId
      qty
    }
    prints {
      printSizeId
      printPosition
      needsDesignHelp
      fileRef
      fileName
    }
    productionNotes
  }
  isAvailable
  warnings
  itemQty
  lineSubtotal
  pricing {
    itemIndex
    modelId
    modelSlug
    modelName
    fabricId
    fabricCode
    fabricName
    isCustomColor
    fabricColorId
    colorName
    colorHex
    basePrice
    fabricAdditionalPrice
    printSpotsTotal
    itemQty
    lineSubtotal
    sizes {
      sizeId
      sizeCode
      qty
      extraCharge
      unitPrice
      lineTotal
    }
    prints {
      printSizeId
      printSizeCode
      printSizeName
      printPosition
      pricePerSpot
    }
  }
  createdAt
  updatedAt
`;

const MY_CART_QUERY = `
  query MyCart {
    myCart {
      items {
        ${CART_ITEM_FIELDS}
      }
      summary {
        totalItems
        maxItems
        availableItemCount
        unavailableItemCount
        totalQty
        subtotalAmount
        dpEligible
        dpMinQty
        dpPercent
        dpAmount
        settlementAmount
      }
    }
  }
`;

const ADD_CART_ITEM_MUTATION = `
  mutation AddCartItem($input: UpsertCartItemInput!) {
    addCartItem(input: $input) {
      ${CART_ITEM_FIELDS}
    }
  }
`;

const UPDATE_CART_ITEM_MUTATION = `
  mutation UpdateCartItem($cartItemUuid: String!, $input: UpsertCartItemInput!) {
    updateCartItem(cartItemUuid: $cartItemUuid, input: $input) {
      ${CART_ITEM_FIELDS}
    }
  }
`;

const DELETE_CART_ITEM_MUTATION = `
  mutation DeleteCartItem($cartItemUuid: String!) {
    deleteCartItem(cartItemUuid: $cartItemUuid) {
      cartItemUuid
    }
  }
`;

/**
 * Mengunggah file desain pelanggan ke `POST /api/uploads/design` (bucket privat `designs`).
 * Tetap menggunakan REST multipart sesuai standar Apollo Server untuk unggahan biner.
 */
export async function uploadDesignFile(file: File): Promise<DesignUploadResultDto> {
  const formData = new FormData();
  formData.append('file', file);

  const response = await api.post<ApiSuccessResponse<DesignUploadResultDto>>(
    '/uploads/design',
    formData,
    {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    }
  );
  return response.data.data;
}

/**
 * Mengambil seluruh item keranjang milik pengguna beserta kalkulasi harga dinamis dari server.
 */
export async function getCartItems(): Promise<CartListResponseDto> {
  const data = await graphqlRequest<{ myCart: CartListResponseDto }>({
    operationName: 'MyCart',
    query: MY_CART_QUERY,
  });
  return data.myCart;
}

/**
 * Menambahkan 1 konfigurasi Custom Lab ke keranjang (`mutation addCartItem`).
 */
export async function addCartItem(payload: UpsertCartItemRequestDto): Promise<CartItemDto> {
  const data = await graphqlRequest<
    { addCartItem: CartItemDto },
    { input: UpsertCartItemRequestDto }
  >({
    operationName: 'AddCartItem',
    query: ADD_CART_ITEM_MUTATION,
    variables: { input: payload },
  });
  return data.addCartItem;
}

/**
 * Memperbarui konfigurasi item keranjang (`mutation updateCartItem`).
 */
export async function updateCartItem(
  cartItemUuid: string,
  payload: UpsertCartItemRequestDto
): Promise<CartItemDto> {
  const data = await graphqlRequest<
    { updateCartItem: CartItemDto },
    { cartItemUuid: string; input: UpsertCartItemRequestDto }
  >({
    operationName: 'UpdateCartItem',
    query: UPDATE_CART_ITEM_MUTATION,
    variables: { cartItemUuid, input: payload },
  });
  return data.updateCartItem;
}

/**
 * Menghapus item keranjang (`mutation deleteCartItem`).
 */
export async function deleteCartItem(cartItemUuid: string): Promise<{ cartItemUuid: string }> {
  const data = await graphqlRequest<
    { deleteCartItem: { cartItemUuid: string } },
    { cartItemUuid: string }
  >({
    operationName: 'DeleteCartItem',
    query: DELETE_CART_ITEM_MUTATION,
    variables: { cartItemUuid },
  });
  return data.deleteCartItem;
}
