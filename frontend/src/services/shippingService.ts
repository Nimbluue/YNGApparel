import type { ShippingCalculationResultDto, ShippingRatesInputDto } from '@yng/shared';
import { graphqlRequest } from './graphqlClient';

export const shippingQueryKeys = {
  rates: (input: ShippingRatesInputDto) =>
    [
      'shipping',
      'rates',
      [...(input.cartItemUuids ?? [])].sort().join(','),
      input.addressUuid ?? '',
      input.provinceId ?? '',
      input.provinceName ?? '',
      input.regencyId ?? '',
      input.districtId ?? '',
    ] as const,
};

const SHIPPING_RATES_QUERY = /* GraphQL */ `
  query ShippingRates($input: ShippingRatesInput!) {
    shippingRates(input: $input) {
      itemsWeightGram
      packagingWeightGram
      totalWeightGram
      chargeableWeightKg
      originLabel
      pickupAddress
      pickupHours
      options {
        method
        courierCode
        courierName
        serviceCode
        serviceName
        cost
        etd
        source
      }
    }
  }
`;

export async function getShippingRates(
  input: ShippingRatesInputDto
): Promise<ShippingCalculationResultDto> {
  const data = await graphqlRequest<
    { shippingRates: ShippingCalculationResultDto },
    { input: ShippingRatesInputDto }
  >({
    operationName: 'ShippingRates',
    query: SHIPPING_RATES_QUERY,
    variables: { input },
  });
  return data.shippingRates;
}
