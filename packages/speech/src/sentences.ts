/** A long text is spoken by several voice workers at once, sentence by sentence, and joined again. */
export type Say = (text: string) => Promise<Float32Array>;

/** The sentences of a text from TextNormalizer.forTts. Short ones ("Hi!") stay with their neighbour, "Mr." is not an end. */
export function sentencesOf(text: string): string[] {
  const out: string[] = [];
  let open = '';
  for (const part of text.match(/[^.!?]+[.!?]*\s*/g) ?? []) {
    open += part;
    if (open.replace(/[^A-Za-z]/g, '').length >= 5 && !/\b(?:Mrs?|Ms|Dr|St|Prof|vs|[A-Z])\.\s*$/.test(open)) { out.push(open.trim()); open = ''; }
  }
  if (open.trim()) { if (out.length) out[out.length - 1] += ` ${open.trim()}`; else out.push(open.trim()); }
  return out;
}

/** `main` always works; `helpers` are extra. What a helper fails to say, `main` says. */
export async function sayTogether(text: string, main: Say, helpers: Say[]): Promise<Float32Array> {
  const parts = helpers.length ? sentencesOf(text) : [];
  if (parts.length < 2) return main(text);
  const sounds = new Map<number, Float32Array>(), todo = parts.map((_, i) => i).sort((a, b) => parts[b]!.length - parts[a]!.length); // the longest first
  const work = async (say: Say) => { for (let i = todo.shift(); i !== undefined; i = todo.shift()) sounds.set(i, await say(parts[i]!)); };
  await Promise.all([work(main), ...helpers.map((say) => work(say).catch(console.error))]);
  for (const [i, part] of parts.entries()) if (!sounds.has(i)) sounds.set(i, await main(part));
  const joined = new Float32Array([...sounds.values()].reduce((n, s) => n + s.length, 0));
  let at = 0;
  for (const i of parts.keys()) { joined.set(sounds.get(i)!, at); at += sounds.get(i)!.length; }
  return joined;
}
