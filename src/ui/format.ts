import { CATALOGUE } from '@/seed/catalogue';
import { PARAMS } from '@/seed/params';
import type { PointDef, SimEvent, Value } from '@/engine/core/types';
import { assetName, has, t } from '@/i18n';

export const pointDefs = new Map<string, PointDef>(CATALOGUE.points.map((p) => [p.id, p]));
const two = (n: number) => String(n).padStart(2, '0');
const local = (time: number) => new Date((time + PARAMS.localOffset) * 1000);
export const hhmm = (time: number, sec = false) => { const d = local(time); return `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}${sec ? ':' + two(d.getUTCSeconds()) : ''}`; };
export const utcTime = (time: number) => { const d = new Date(time * 1000); return `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`; };
export const dayName = (time: number) => new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(local(time));
export const when = (time: number) => `${dayName(time)} ${hhmm(time)}`;
export const span = (s: number) => { const m = Math.max(0, Math.round(s / 60)); return m < 60 ? `${m} min` : m < 2880 ? `${Math.floor(m / 60)} h ${two(m % 60)} min` : `${Math.round(m / 1440)} days`; };
export const fmt = (v: number, digits = 0) => v.toLocaleString('en-GB', { minimumFractionDigits: digits, maximumFractionDigits: digits });
export function showValue(id: string, v: Value | undefined): string {
  if (v === undefined) return '–';
  const d = pointDefs.get(id);
  if (typeof v === 'boolean') return d?.labels ? t(d.labels[String(v)] ?? '') : v ? t('common.on') : t('common.off');
  if (typeof v === 'string') return has(v) ? t(v) : v;
  return `${fmt(v === 0 ? 0 : v, d?.digits ?? 1)}${d?.unit ? ' ' + d.unit : ''}`;
}
export const pointName = (id: string, withAsset = false) => { const d = pointDefs.get(id); return d ? (withAsset ? `${assetName(d.asset)}: ` : '') + t('point.' + d.name) : id; };
/** Codes in an event that have their own word. */
const WORDS: Record<string, Record<string, string>> = { 'inc.start': { kind: 'inc.kind.' }, 'inc.known': { kind: 'inc.kind.', by: 'inc.by.' }, 'inc.act': { act: 'inc.act.' }, 'inc.proof': { act: 'inc.act.' }, 'sec.start': { kind: 'sec.kind.' }, 'sec.step': { step: 'sec.step.' }, 'storm.hit': { what: 'plan.hit.' }, 'quay.done': { what: 'chd.part.' }, 'oil.start': { oil: 'oil.kind.' }, 'cyber.step': { step: 'it.step.' }, 'work.new': { part: 'upk.part.' }, 'work.start': { part: 'upk.part.' }, 'work.done': { part: 'upk.part.' }, 'part.stop': { part: 'upk.part.' } };
export function eventText(e: SimEvent, hide = true): string {
  const d = (e.data ?? {}) as Record<string, string | number | undefined>;
  if (hide && d.hidden) return t('event.fault.hidden');
  const flatKey = 'event.' + e.type, key = has(flatKey) ? flatKey : 'event.' + e.type.replace('.', '_');
  const vars: Record<string, string | number | undefined> = { ...d, asset: assetName(e.asset) };
  if (d.code) vars.alarm = t(`alarms.${d.code}.name`);
  if (e.type === 'sim.stage') vars.stage = t(`scn.${d.id}.s.${d.stage}`);
  if (d.fault) vars.fault = t('fault.' + d.fault);
  if (d.by) vars.by = t('role.' + d.by);
  vars.ship = assetName(String(d.ship ?? e.asset)); if (d.reason) vars.reason = t('ship.reason.' + d.reason).toLowerCase();
  if (typeof d.why === 'string') vars.why = t(has('why_.' + d.why) ? 'why_.' + d.why : d.why);
  if (typeof d.step === 'string') vars.step = t('lstep.' + d.step).toLowerCase(); if (typeof d.what === 'string') vars.what = t('svc.what.' + d.what).toLowerCase();
  const w = WORDS[e.type]; if (w) for (const k in w) vars[k] = k === 'kind' ? t(w[k]! + d[k]) : t(w[k]! + d[k]).toLowerCase();
  if (d.action) { vars.action = t('action.' + d.action); const v = d.value as unknown; vars.value = v === null || v === undefined || (v === true && !has(`action.${d.action}.true`)) ? '' : typeof v === 'object' ? '' : has(`action.${d.action}.${String(v)}`) ? t(`action.${d.action}.${String(v)}`) : typeof v === 'number' ? fmt(v, v % 1 ? 1 : 0) : String(v); }
  return t(key, vars).replace(/ +\./, '.');
}
