import type { IconName } from './Icon';

/** Màu nhận diện của kí hiệu đứng riêng trên nền sáng/tối (không dùng trên nút nền đặc). */
const tones: Partial<Record<IconName, string>> = {
  lifebuoy: 'text-red-600 dark:text-red-300',
  traffic: 'text-amber-600 dark:text-amber-300',
  'multi-stop': 'text-indigo-600 dark:text-indigo-300',
  bookmark: 'text-emerald-600 dark:text-emerald-300',
  sparkles: 'text-violet-600 dark:text-violet-300',
  user: 'text-sky-600 dark:text-sky-300',
  pin: 'text-rose-600 dark:text-rose-300',
  directions: 'text-blue-600 dark:text-blue-300',
  cube: 'text-violet-600 dark:text-violet-300',
  compass: 'text-rose-600 dark:text-rose-300',
  clock: 'text-amber-600 dark:text-amber-300',
  'current-location': 'text-blue-600 dark:text-blue-300',
  layers: 'text-teal-600 dark:text-teal-300',
  restaurant: 'text-orange-600 dark:text-orange-300',
  cafe: 'text-amber-700 dark:text-amber-300',
  hotel: 'text-indigo-700 dark:text-indigo-300',
  attraction: 'text-emerald-600 dark:text-emerald-300',
  museum: 'text-violet-600 dark:text-violet-300',
  bus: 'text-cyan-600 dark:text-cyan-300',
  pharmacy: 'text-green-600 dark:text-green-300',
  atm: 'text-teal-600 dark:text-teal-300',
  fuel: 'text-red-600 dark:text-red-300',
  ev: 'text-blue-600 dark:text-blue-300',
};

export const iconTone = (name: IconName) => tones[name] ?? 'text-slate-600 dark:text-slate-300';
