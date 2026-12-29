/** Exercise and result codes: short text that people copy from one computer to another. A code hides an answer from a quick look only. It is no protection. */
const sum = (s: string) => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 46656; return h.toString(36).padStart(3, '0'); };
export function encode(o: object): string { const b = btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), r = [...b].reverse().join(''); return 'M' + sum(r) + r; }
export function decode(text: string): Record<string, unknown> | null {
  const s = text.replace(/\s+/g, ''); if (s[0] !== 'M' || sum(s.slice(4)) !== s.slice(1, 4)) return null;
  try { const v: unknown = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob([...s.slice(4)].reverse().join('').replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)))); return v && typeof v === 'object' ? (v as Record<string, unknown>) : null; } catch { return null; }
}
