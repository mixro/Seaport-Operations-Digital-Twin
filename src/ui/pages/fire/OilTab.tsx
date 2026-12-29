import type { SpillView } from '@/engine/modules/spill';
import { assetName, t } from '@/i18n';
import { BOOMS, PROTECT, SPILL } from '@/seed/safety';
import { command, useNum, useView } from '@/store/twin';
import { AlarmList } from '../../components/Alarms';
import { Bar, Grid, Section } from '../../components/basic';
import { FaultPanel, PointTable } from '../../components/Points';
import { PortMap, pts, WindArrow } from '../../components/PortMap';
import { Tile } from '../../components/Terminal';
import { TrendChart } from '../../components/TrendChart';
import { fmt } from '../../format';
import { Row } from '../BulkPage';
import { AutoMode } from '../FirePage';

const LOOK = ['#9fb6c4', '#c77fb0', '#3a2a22'], colour = (mm: number) => LOOK[mm < SPILL.look[1] ? 0 : mm < SPILL.look[2] ? 1 : 2]!;
export function OilTab() {
  const v = useView<SpillView>('spill')!, wdir = useNum('ENV.WDIR'), wind = useNum('ENV.WIND'), s = v.sum, all = Math.max(0.001, s.spilled), parts = [['float', v.floating, 'var(--ink)'], ['got', s.got, 'var(--ok)'], ['air', s.air, 'var(--c1)'], ['mixed', s.mixed, 'var(--c7)'], ['shore', s.shore, 'var(--c2)']] as const, error = s.spilled - v.floating - s.got - s.air - s.mixed - s.shore;
  return <Grid>
    <Section id="slick" title={t('fr.slick')} span={12} hint={t('fr.slickHint')}>
      <PortMap x0={-1650} y1={420} w={4300} h={2300} label={t('fr.slick')} minWidth={720}>
        {PROTECT.map((p) => { const x = Math.max(-1650, p.x0), w = Math.min(2650, p.x1) - x; return <g key={p.id}><rect x={x} y={-p.y1} width={w} height={p.y1 - p.y0} fill="var(--ok)" fillOpacity=".25" stroke="var(--ok)" strokeWidth="6" /><text x={x + w / 2} y={-p.y0 + 52} textAnchor="middle" fontSize="72" fill="var(--ink)">{t('fr.' + p.id.toLowerCase())}</text></g>; })}
        {v.cells.map(([x, y, mm], i) => <rect key={i} x={x - 20} y={-y - 20} width="41" height="41" fill={colour(mm)} opacity={mm < SPILL.look[1] ? 0.55 : 0.85} />)}
        {BOOMS.map((b) => { const q = v.booms.find((x) => x.id === b.id)!; return <polyline key={b.id} points={pts(b.line)} fill="none" stroke={q.f > 0 ? 'var(--c2)' : 'var(--mute)'} strokeWidth={q.f > 0 ? 16 : 6} pathLength={100} strokeDasharray={q.state === 'up' ? undefined : q.f > 0 ? `${q.f * 100} 100` : '1.5 2'}><title>{assetName(b.id)}</title></polyline>; })}
        {v.boats.map((b) => <g key={b.id} transform={`translate(${b.x} ${-b.y})`}><path transform={`rotate(${(b.h * 180) / Math.PI})`} d="M0 -44L20 -10V36H-20V-10Z" fill="var(--c2)" stroke="var(--panel)" strokeWidth="6" />{b.state !== 'home' && <text y="84" textAnchor="middle" fontSize="72" fill="var(--ink)" stroke="var(--panel)" strokeWidth="16" paintOrder="stroke">{assetName(b.id)}</text>}</g>)}
        <WindArrow x={2520} y={1620} from={wdir} speed={`${fmt(wind)} m/s`} />
      </PortMap>
      <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">{(['thick', 'rainbow', 'silver'] as const).map((k, i) => <span key={k}><span aria-hidden="true" className="mr-1.5 inline-block size-3 rounded-sm" style={{ background: LOOK[2 - i] }} />{t('fr.' + k)}</span>)}</p>{!v.first || v.ended ? <p className="mt-2 text-mute">{t('fr.noOil')}</p> : null}
    </Section>
    <Section id="goes" title={t('fr.goes')} span={6} hint={t('fr.goesHint')}><div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-3"><Tile k={t('fr.spilled')} v={`${fmt(s.spilled, 1)} m³`} sub={v.oil ? t('oil.kind.' + v.oil) : ''} /><Tile k={t('point.oilArea')} v={`${fmt(v.area, 1)} ha`} /><Tile k={t('fr.error')} v={`${fmt(Math.abs(error) < 0.006 ? 0 : error, 2)} m³`} tone="text-ok" /></div>
      <div className="mb-3 flex h-6 overflow-hidden rounded bg-sunk" role="img" aria-label={parts.map(([k, x]) => `${t('fr.' + k)} ${fmt((x / all) * 100)} %`).join(', ')}>{parts.map(([k, x, c]) => <span key={k} style={{ width: `${(x / all) * 100}%`, background: c }} />)}</div>
      <dl className="num grid grid-cols-[1fr_auto_auto] gap-x-4 gap-y-1">{parts.map(([k, x, c]) => <div key={k} className="contents"><dt><span aria-hidden="true" className="mr-2 inline-block size-3 rounded-sm" style={{ background: c }} />{t('fr.' + k)}</dt><dd className="text-right font-semibold">{fmt(x, 2)} m³</dd><dd className="text-right text-mute">{s.spilled > 0 ? `${fmt((x / all) * 100)} %` : ''}</dd></div>)}</dl></Section>
    <Section id="resp" title={t('fr.resp')} span={6} hint={t('fr.respHint')}><div className="space-y-3"><AutoMode on={v.auto} target="OIL" action="spill.auto" label={t('fr.resp')} />{v.booms.map((b) => <div key={b.id}><Row k={assetName(b.id)}><span className="text-sm text-mute">{t('fr.boom.' + b.state)}</span><button className={`btn ${b.want ? 'btn-on' : ''}`} onClick={() => void command(b.id, 'spill.boom', !b.want)}>{t(b.want ? 'fr.take' : 'fr.lay')}</button></Row>{b.f > 0 && b.f < 1 && <Bar f={b.f} tone="ok" />}</div>)}
      <Row k={t('fr.skims')}><button className={`btn ${v.sent ? 'btn-on' : ''}`} onClick={() => void command('OIL', 'spill.skim', !v.sent)}>{t(v.sent ? 'fr.recall' : 'fr.send')}</button></Row>{v.boats.map((b) => <div key={b.id} className="text-sm"><div className="num flex justify-between"><span>{assetName(b.id)}: {t('fr.skim.' + b.state)}</span><b>{fmt(b.load, 1)} / {SPILL.tank} m³</b></div><Bar f={b.load / SPILL.tank} tone="ok" /></div>)}</div></Section>
    <Section id="alarms" title={t('fr.alarms')} span={6}><AlarmList system="spill" /></Section>
    <Section id="faults" title={t('fr.faults')} span={6}><FaultPanel system="spill" /><ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm">{[1, 2, 3].map((n) => <li key={n}>{t('fr.k.' + n)}</li>)}</ul></Section>
    <Section id="trend" title={t('fr.trend2')} span={12}><TrendChart ids={['OIL.FLOAT', 'OIL.GOT', 'OIL.SHORE', 'OIL.AREA']} hours={12} height={120} /></Section>
    <Section id="points" title={t('fr.points')} span={12}><PointTable ids={['OIL.FLOAT', 'OIL.AREA', 'OIL.GOT', 'OIL.AIR', 'OIL.SHORE', 'OIL.REEDS', 'OIL.INTAKE', 'OIL.BOOMS', 'OIL.SEEN', 'OIL.ERR']} /></Section>
  </Grid>;
}
