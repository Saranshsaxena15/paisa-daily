import type { CategoryId } from './types.ts';

export interface Category {
  id: CategoryId;
  label: string;
  emoji: string;
  color: string;
  keywords: string[];
}

export const CATEGORIES: Category[] = [
  { id: 'food', label: 'Food', emoji: '🍜', color: '#FF8A65', keywords: ['swiggy', 'zomato', 'restaurant', 'dominos', 'domino', 'pizza', 'kfc', 'mcdonald', 'burger', 'biryani', 'dhaba', 'eatsure', 'lunch', 'dinner', 'breakfast', 'snack', 'canteen', ' mess'] },
  { id: 'groceries', label: 'Groceries', emoji: '🛒', color: '#81C784', keywords: ['blinkit', 'zepto', 'bigbasket', 'instamart', 'dmart', 'grocery', 'grocer', 'kirana', 'jiomart', 'reliance fresh', 'more retail', 'vegetable', 'sabzi', 'milk', 'dairy', 'fruits'] },
  { id: 'coffee', label: 'Coffee & Tea', emoji: '☕', color: '#C49A6C', keywords: ['starbucks', 'coffee', 'chai', ' tea', 'third wave', 'blue tokai', 'ccd', 'cafe coffee day', 'chaayos'] },
  { id: 'transport', label: 'Transport', emoji: '🚕', color: '#64B5F6', keywords: ['uber', ' ola', 'rapido', 'metro', 'irctc', 'petrol', 'fuel', 'diesel', 'hpcl', 'bpcl', 'iocl', 'indian oil', 'fastag', 'parking', ' auto', ' cab', ' bus', 'redbus'] },
  { id: 'shopping', label: 'Shopping', emoji: '🛍️', color: '#F06292', keywords: ['amazon', 'flipkart', 'myntra', 'ajio', 'meesho', 'nykaa', 'tata cliq', 'decathlon', 'zara', 'h&m', 'uniqlo', 'lifestyle', 'westside', 'croma', 'reliance digital'] },
  { id: 'bills', label: 'Bills & Recharge', emoji: '💡', color: '#FFD54F', keywords: ['airtel', ' jio', 'vodafone', 'bsnl', 'electricity', 'bescom', 'tata power', 'adani', 'broadband', 'recharge', ' gas', 'water bill', ' dth', 'tata play', ' bill'] },
  { id: 'rent', label: 'Rent & Home', emoji: '🏠', color: '#A1887F', keywords: [' rent', 'nobroker', 'maintenance', 'society', 'landlord', 'urban company', 'urbanclap'] },
  { id: 'entertainment', label: 'Fun', emoji: '🎬', color: '#BA68C8', keywords: ['netflix', 'spotify', 'hotstar', 'prime video', 'youtube', 'bookmyshow', ' pvr', 'inox', 'movie', 'steam', 'playstation', 'concert', 'district'] },
  { id: 'health', label: 'Health', emoji: '💊', color: '#4DB6AC', keywords: ['apollo', 'pharmeasy', 'netmeds', '1mg', 'medplus', 'pharmacy', 'chemist', 'hospital', 'clinic', 'doctor', ' gym', ' cult', ' lab'] },
  { id: 'education', label: 'Learning', emoji: '📚', color: '#7986CB', keywords: ['udemy', 'coursera', 'byju', 'unacademy', ' book', 'stationery', 'course', 'tuition', 'college', 'school', ' fees', 'kindle'] },
  { id: 'travel', label: 'Travel', emoji: '✈️', color: '#4FC3F7', keywords: ['makemytrip', 'goibibo', 'indigo', 'air india', 'vistara', 'akasa', 'spicejet', 'cleartrip', 'ixigo', ' oyo', 'airbnb', 'hotel', 'booking.com', 'agoda'] },
  { id: 'gifts', label: 'Gifts & Family', emoji: '🎁', color: '#E57373', keywords: [' gift', 'ferns', ' igp', 'archies', 'donation', 'temple'] },
  { id: 'personal', label: 'Self-care', emoji: '💅', color: '#F48FB1', keywords: ['salon', ' spa', 'haircut', 'barber', 'parlour', 'parlor', 'grooming'] },
  { id: 'other', label: 'Other', emoji: '✨', color: '#90A4AE', keywords: [] },
];

const BY_ID = Object.fromEntries(CATEGORIES.map((c) => [c.id, c])) as Record<CategoryId, Category>;

export function getCategory(id: CategoryId): Category {
  return BY_ID[id] ?? BY_ID.other;
}

/**
 * Guess a category from merchant names or notes like "zomato dinner".
 * Keywords with a leading space only match at a word start, so "ola" does not hit "cola".
 */
export function guessCategory(...texts: (string | undefined)[]): CategoryId | null {
  const raw = texts.filter(Boolean).join(' ').toLowerCase().replace(/[^a-z0-9&.]+/g, ' ');
  if (!raw.trim()) return null;
  const hay = ` ${raw} `;
  for (const c of CATEGORIES) {
    for (const k of c.keywords) {
      if (hay.includes(k)) return c.id;
    }
  }
  return null;
}
