import type { PricingQuoteRequestDto, PricingQuoteResponseDto } from '@yng/shared';
import { graphqlRequest } from './graphqlClient';

const PRICING_QUOTE_QUERY = `
  query PricingQuote($input: PricingQuoteInput!) {
    pricingQuote(input: $input) {
      items {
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
      subtotalAmount
      totalQty
      dpEligible
      dpMinQty
      dpPercent
      dpAmount
      settlementAmount
      availablePaymentSchemes
      paymentSchemeOptions {
        scheme
        label
        available
        initialAmount
        remainingAfterInitial
        reason
      }
    }
  }
`;

/**
 * Meminta kalkulasi harga resmi dari server melalui GraphQL (`query pricingQuote`).
 */
export async function requestPricingQuote(
  payload: PricingQuoteRequestDto,
  signal?: AbortSignal
): Promise<PricingQuoteResponseDto> {
  const data = await graphqlRequest<
    { pricingQuote: PricingQuoteResponseDto },
    { input: PricingQuoteRequestDto }
  >({
    operationName: 'PricingQuote',
    query: PRICING_QUOTE_QUERY,
    variables: { input: payload },
    signal,
  });
  return data.pricingQuote;
}

export const fetchPricingQuote = requestPricingQuote;
