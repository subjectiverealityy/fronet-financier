import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatNaira(amount: number): string {
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })
    .format(amount)
    .replace('NGN', '₦')
    .trim()
}

export function formatNairaFull(amount: number): string {
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
    .format(amount)
    .replace('NGN', '₦')
    .trim()
}

export function formatGB(gb: number): string {
  if (gb >= 1000) return `${(gb / 1000).toFixed(1)} TB`
  return `${gb.toFixed(1)} GB`
}

export function getMonthName(month: number): string {
  return new Date(2000, month - 1).toLocaleString('en-NG', { month: 'long' })
}

export function getInitials(name: string): string {
  return name
    .split(' ')
    .slice(0, 2)
    .map((w) => w[0] ?? '')
    .join('')
    .toUpperCase()
}

export const MONTHS = Array.from({ length: 12 }, (_, i) => ({
  value: i + 1,
  label: new Date(2000, i).toLocaleString('en-NG', { month: 'long' }),
}))

export const YEARS = [2024, 2025, 2026]

// For backend amounts: decimal strings or numbers in a given currency code.
// For the PROPOSED position shapes, which hold integer kobo (₦1 = 100 kobo).
export const koboToNaira = (kobo: number) => kobo / 100
export const nairaToKobo = (naira: number) => Math.round(naira * 100)
export const formatKobo = (kobo: number, currency: string) => formatMoney(koboToNaira(kobo), currency)

export function formatMoney(amount: string | number, currency: string): string {
  try {
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    })
      .format(Number(amount))
      .replace('NGN', '₦')
      .trim()
  } catch {
    // Unknown currency code: show it plainly rather than crash.
    return `${currency} ${amount}`
  }
}
