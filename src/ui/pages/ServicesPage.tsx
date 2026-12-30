import { scrolls } from '@/ui/scrolls';
import type { ServicesView } from '@/engine/modules/services';
import { assetName, t } from '@/i18n';
import { BUNKER_CHECKS, FUELS, SERVICES, SERVE, type Service } from '@/seed/terminals';
import { SHIP_TYPES } from '@/seed/ships';
import { command, useView } from '@/store/twin';
import { AlarmList } from '../components/Alarms';
import { Bar, Grid, Page, Section, Seg } from '../components/basic';
import { Diagram } from '../components/Diagram';
import { FaultPanel, PointTable, Reading } from '../components/Points';
import { Facts, useCalls } from '../components/Ships';
import { See, Tile } from '../components/Terminal';
import { TrendChart } from '../components/TrendChart';
import { fmt } from '../format';
import { Row } from './BulkPage';

export default function ServicesPage() {
  const v = useView<ServicesView>('services')!;
  return <Page id="services" title={t('page.services')}>
    <Grid>
      <Section id="map" title={t('svc.map')} span={12} hint={t('svc.mapHint')}>
        <dl className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">{([['bargeState', 'SVC.BARGE'], ['bunkerFlow', 'SVC.FLOW'], ['orders', 'SVC.OPEN'], ['dirtyTank', 'SVC.TANK'], ['fuelSpilled', 'SVC.SPILL']] as const).map(([k, id]) => <div key={id} className="rounded-md bg-sunk px-3 py-2"><dt className="text-sm text-mute">{t('point.' + k)}</dt><dd><Reading id={id} /></dd></div>)}</dl><Basin v={v} />
      </Section>
      <Section id="orders" title={t('svc.orders')} span={7} hint={t('svc.ordersHint')}><Orders v={v} /></Section>
      <Section id="checks" title={t('svc.checks')} span={5} hint={t('svc.checksHint')}><Bunker v={v} /></Section>
      <Section id="fuels" title={t('svc.fuels')} span={8} hint={t('svc.fuelsHint')}><div className="overflow-x-auto" ref={scrolls}><table className="w-full text-sm"><thead><tr className="text-mute">{['fuel', 'energy', 'volume', 'temp', 'co2', 'note'].map((k) => <th key={k} className="cell font-medium">{t('svc.' + k)}</th>)}</tr></thead><tbody>{FUELS.map((f) => { const vol = (FUELS[0]!.mj * FUELS[0]!.rho) / (f.mj * f.rho); return <tr key={f.id}><td className="cell font-medium">{t('svc.f.' + f.id)}</td><td className="cell num">{f.mj}</td><td className="cell num min-w-28">{fmt(vol, 1)} m³<Bar f={vol / 4} tone="ok" /></td><td className="cell num whitespace-nowrap">{f.temp} °C</td><td className="cell num">{f.co2}</td><td className="cell min-w-48">{t('svc.n.' + f.id)}</td></tr>; })}</tbody></table></div><p className="mt-2 text-sm text-mute">{t('svc.co2note')}</p></Section>
      <Section id="total" title={t('svc.total')} span={4} hint={t('svc.totalHint')}><Facts rows={[[t('svc.ships'), fmt(v.ships)], ...SERVICES.map((k): [string, string] => [t('svc.what.' + k), `${fmt(v.sum[k])} ${t('svc.unit.' + k)}`]), [t('svc.tank'), `${fmt(v.tank)} m³`]]} /></Section>
      <Section id="alarms" title={t('svc.alarms')} span={6}><AlarmList system="services" /></Section>
      <Section id="faults" title={t('svc.faults')} span={6}><FaultPanel system="services" /></Section>
      <Section id="trend" title={t('svc.trend')} span={12}><TrendChart ids={['SVC.FLOW', 'SVC.OPEN', 'SVC.TANK']} hours={12} /></Section>
      <Section id="points" title={t('svc.points')} span={12}><PointTable ids={['SVC.OPEN', 'SVC.TANK', 'SVC.BARGE', 'SVC.FLOW', 'SVC.SPILL', 'SVC.STOP']} /></Section>
    </Grid>
  </Page>;
}
function Basin({ v }: { v: ServicesView }) {
  const ships = useCalls().ships.filter((s) => s.y > -900 && s.x > -1300), Y = (y: number) => 40 - y, b = v.barge, w = (SERVE.barge.L * 1.4) / 2; return <Diagram w={3400} h={760} label={t('svc.diagram')} minWidth={900}><g transform="translate(1200 0)">
    <rect x="-1200" y="0" width="3400" height="40" fill="var(--sunk)" /><rect x="-1200" y="40" width="3400" height="720" fill="var(--water)" /><path d="M-1200 40H2200" stroke="var(--ink)" strokeWidth="6" /><path d={`M-1080 ${Y(-240)}H-820M-950 ${Y(-228)}V40`} stroke="var(--ink)" strokeWidth="10" /><path d={`M${SERVE.barge.home[0]} ${Y(-150)}L1800 ${Y(-215)}H-300`} stroke="var(--mute)" strokeWidth="4" strokeDasharray="20 18" fill="none" />
    {ships.map((s) => { const q = SHIP_TYPES[s.kind], L = q.L / 2, B = q.B / 2; return <g key={s.id}><path transform={`translate(${s.x} ${Y(s.y)}) rotate(${(s.psi * 180) / Math.PI - 90})`} d={`M${-L} ${-B}H${L * 0.75}L${L} 0L${L * 0.75} ${B}H${-L}Z`} fill={s.call === b.call ? 'var(--accent-soft)' : 'var(--panel)'} stroke="var(--ink)" strokeWidth="4" /><text x={s.x} y={Y(s.y) + 72 + (s.kind === 'large' ? 12 : 0)} textAnchor="middle" fontSize="36" fill="var(--ink)">{assetName(s.id)}</text></g>; })}
    <g transform={`translate(${b.x} ${Y(b.y)}) rotate(${(b.h * 180) / Math.PI - 90})`}><path d={`M${-w} -14H${w * 0.7}L${w} 0L${w * 0.7} 14H${-w}Z`} fill={b.state === 'side' ? 'var(--ok)' : 'var(--c2)'} stroke="var(--ink)" strokeWidth="4" /></g><circle cx={b.x} cy={Y(b.y)} r="80" fill="none" stroke="var(--c2)" strokeWidth="6" /><text x={b.x} y={Y(b.y) + 128} textAnchor="middle" fontSize="36" fontWeight="600" fill="var(--c2)">{assetName('BARGE-1')}</text></g></Diagram>;
}
function Orders({ v }: { v: ServicesView }) {
  const calls = useCalls().calls.filter((c) => ['working', 'alongside'].includes(c.status)); const TONE: Record<string, string> = { run: 'text-ok', stopped: 'text-warn', checks: 'text-accent', missed: 'text-crit' };
  return <div className="space-y-3"><div className="overflow-x-auto" ref={scrolls}><table className="w-full text-sm"><thead><tr className="text-mute">{['ship', 'service', 'amount', 'st'].map((k) => <th key={k} className="cell font-medium">{t('svc.' + k)}</th>)}</tr></thead><tbody>{v.orders.map((o) => <tr key={o.id}><td className="cell whitespace-nowrap">{assetName(o.ship)}</td><td className="cell whitespace-nowrap">{t('svc.what.' + o.what)}</td><td className="cell num min-w-36">{fmt(o.done)} / {fmt(o.need)} {t('svc.unit.' + o.what)}<Bar f={o.done / o.need} tone="ok" /></td><td className={`cell ${TONE[o.state] ?? 'text-mute'}`}>{t('svc.state.' + o.state)}{o.why && o.state !== 'done' ? `: ${t('svc.why.' + o.why)}` : ''}</td></tr>)}</tbody></table>{!v.orders.length && <p className="text-mute">{t('svc.none')}</p>}</div>
    {calls.length > 0 && <form className="flex flex-wrap items-end gap-2 border-t border-line pt-3" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); void command(String(f.get('ship')), 'services.order', String(f.get('what'))); }}><label className="text-sm text-mute">{t('svc.ship')}<select name="ship" className="field block">{calls.map((c) => <option key={c.id} value={c.ship}>{assetName(c.ship)}</option>)}</select></label><label className="text-sm text-mute">{t('svc.service')}<select name="what" className="field block">{SERVICES.map((k: Service) => <option key={k} value={k}>{t('svc.what.' + k)}</option>)}</select></label><button className="btn btn-on">{t('svc.order')}</button></form>}</div>;
}
function Bunker({ v }: { v: ServicesView }) {
  const o = v.orders.find((q) => q.id === v.barge.order), b = v.barge; return <div className="space-y-3"><Row k={t('svc.mode')}><Seg label={t('svc.mode')} value={v.auto ? 'auto' : 'manual'} options={[{ v: 'auto', text: t('common.auto') }, { v: 'manual', text: t('common.manual') }]} onChange={(x) => void command('BARGE-1', 'services.auto', x === 'auto')} /></Row>
    {o ? <><p><b>{assetName(o.ship)}</b> <span className="text-mute">{t('svc.state.' + o.state)}</span></p><p className="num text-sm">{fmt(o.done)} / {fmt(o.need)} t</p><Bar f={o.done / o.need} tone="ok" /></> : <p className="text-mute">{t('svc.noJob')}</p>}
    <ul className="space-y-1">{BUNKER_CHECKS.map((k) => <li key={k}><label className="flex min-h-9 items-center gap-3 text-sm"><input type="checkbox" className="size-5 shrink-0 accent-(--accent)" disabled={o?.state !== 'checks'} checked={!!v.checks[k]} onChange={() => void command('BARGE-1', 'services.check', k)} /><span className="first-letter:uppercase">{t('bunk.' + k)}</span></label></li>)}</ul>
    <div className="flex gap-2"><button className="btn flex-1" onClick={() => void command('BARGE-1', 'services.start')}>{t('svc.start')}</button><button className="btn flex-1 border-crit font-semibold text-crit" onClick={() => void command('BARGE-1', 'services.stop')}>{t('svc.stop')}</button></div>
    <div className="grid grid-cols-2 gap-2"><Tile k={t('svc.load')} v={`${fmt(b.load)} t`} /><Tile k={t('svc.spill')} v={`${fmt(v.spill)} l`} tone={v.spill ? 'text-crit' : ''} /></div><See id="BARGE-1" /></div>;
}
