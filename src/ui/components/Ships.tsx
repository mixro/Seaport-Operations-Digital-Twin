import { useNavigate } from 'react-router';
import type { CallRow, CallsView, ShipRow } from '@/engine/modules/calls';
import { assetName, t } from '@/i18n';
import { SHIP_TYPES } from '@/seed/ships';
import { useScene, type Mode } from '@/store/scene';
import { useView } from '@/store/twin';
import { fmt } from '../format';

export const KN = 1.943844;
export const useCalls = () => useView<CallsView>('calls')!;
export const kindName = (k: ShipRow['kind']) => t('ship.kind.' + k);
export const statusOf = (c: { status: CallRow['status'] }) => t('ship.status.' + c.status);
export const waitText = (c: CallRow) => (c.wait ? t('ship.reason.' + c.wait) : '');
export const deg = (psi: number) => String(Math.round((((psi * 180) / Math.PI) % 360 + 360) % 360) % 360).padStart(3, '0') + '°';
/** Buttons that show one ship in the 3D port. */
export function In3D({ id, moving }: { id: string; moving: boolean }) {
  const nav = useNavigate(), set = useScene((s) => s.set); const go = (mode: Mode) => { set({ selected: id }); void nav(`/port3d?mode=${mode}&place=${id}&select=${id}`); };
  return <><button className="btn" onClick={() => go('follow')}>{t('ship.see3d')}</button>{moving && <button className="btn" onClick={() => go('bridge')}>{t('ship.bridge')}</button>}</>;
}
export const Facts = ({ rows }: { rows: [string, string | number | null | undefined, string?][] }) => <dl className="num text-sm">{rows.filter((r) => r[1] !== null && r[1] !== undefined && r[1] !== '').map(([k, v, tone]) => <div key={k} className="flex justify-between gap-4 border-b border-line py-1"><dt className="text-mute">{k}</dt><dd className={`text-right font-medium ${tone ?? ''}`}>{v}</dd></div>)}</dl>;
export function ShipFacts({ s, c }: { s: ShipRow; c?: CallRow }) {
  const q = SHIP_TYPES[s.kind]; const move = s.u > 0.05;
  return <Facts rows={[[t('ship.type'), kindName(s.kind)], [t('ship.status_'), statusOf(s), s.dead ? 'text-crit' : ''], [t('ship.wait'), c && waitText(c), 'text-warn'], [t('ship.berth'), c && assetName(c.berth)], [t('ship.length'), `${fmt(q.L)} m`], [t('ship.beam'), `${fmt(q.B, q.B % 1 ? 1 : 0)} m`], [t('ship.draught'), `${fmt(s.T, 1)} m`], [t('ship.speed'), move ? `${fmt(s.u * KN, 1)} kn` : null], [t('ship.heading'), deg(s.psi)], [t('ship.clearance'), s.under && `${fmt(s.under.ukc, 1)} m`, s.under && s.under.ukc < 0.8 ? 'text-crit' : ''], [t('ship.pilotOn'), move ? t(s.pilot ? 'ship.aboard' : 'ship.notAboard') : null], [t('ship.tugs'), move ? s.tugs.map((x) => x.slice(4)).join(', ') || t('ship.none') : null], [t('ship.lines'), s.moor?.lines], [t('ship.cargo'), s.moor ? `${fmt(s.load * 100)} %` : null], [t('ship.crew'), fmt(q.crew)]]} />;
}
