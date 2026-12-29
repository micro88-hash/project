/** Texts of the app: the strings.xml files of res/values and its translations converted by tools/strings_to_json.py, plus the web version's own. */
import en from './i18n/en.json' with { type: 'json' };
import own from './i18n/web.json' with { type: 'json' };

export const LANGUAGES = { en: 'English', ja: '日本語', ru: 'Русский', zh: '中文' } as const;
export type Language = keyof typeof LANGUAGES;
type Texts = Record<string, string>;

const KEY = 'lola.language';
const load: Record<Exclude<Language, 'en'>, () => Promise<{ default: Texts }>> = {
  ja: () => import('./i18n/ja.json'), ru: () => import('./i18n/ru.json'), zh: () => import('./i18n/zh.json'),
};
let texts: Texts = {};
let current: Language = 'en';

export async function initLanguage(): Promise<void> {
  let saved = navigator.language.slice(0, 2);
  try { saved = localStorage.getItem(KEY) ?? saved; } catch { /* the browser blocks site data: the start reports it, in this language */ }
  current = saved in LANGUAGES ? saved as Language : 'en';
  texts = { ...(current === 'en' ? {} : (await load[current]()).default), ...(own as Record<Language, Texts>)[current] };
  document.documentElement.lang = current;
}
export const language = () => current;
export function setLanguage(l: Language): void { localStorage.setItem(KEY, l); location.reload(); }

export type TextKey = keyof typeof en | keyof typeof own.en;
export function t(key: TextKey, ...args: (string | number)[]): string {
  const text = texts[key] ?? (en as Texts)[key] ?? (own.en as Texts)[key] ?? key;
  const fill = (x: string) => x.replace(/\{(\d)\}/g, (m, i: string) => String(args[Number(i)] ?? m));
  if (text.startsWith('{0, plural')) { // the <plurals> of Android. With two numbers, as in "2/5 episodes", the second one decides
    const forms = Object.fromEntries([...text.matchAll(/(\w+) \{((?:[^{}]|\{\d\})*)\}/g)].map((m) => [m[1]!, m[2]!]));
    return fill((forms[new Intl.PluralRules(current).select(Number(args.at(-1)))] ?? forms.other ?? '').replaceAll('#', String(args[0])));
  }
  return fill(text);
}
/** An own text in English, to be read aloud by the English voice. */
export const english = (key: keyof typeof own.en): string => own.en[key];
/** One of the texts `<key>.0`, `<key>.1` and so on: the string arrays of Android. */
export function oneOf(key: string): string {
  let n = 0;
  while (`${key}.${n}` in en) n++;
  return t(`${key}.${Math.floor(Math.random() * n)}` as TextKey);
}
