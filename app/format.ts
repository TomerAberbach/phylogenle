/**
 * Formats an age in Mya with as many decimals as its size needs, such as
 * `1,500`, `62`, `5.3`, or `0.25`
 */
export const formatMya = (age: number): string => {
  const decimals = age >= 10 ? 0 : age >= 1 ? 1 : 2
  return age.toLocaleString(`en-US`, {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  })
}
