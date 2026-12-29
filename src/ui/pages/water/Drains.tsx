import type { DrainsState } from '@/engine/modules/drains';
import { assetName, t } from '@/i18n';
import { DRAINS, RAIN as R, SEWAGE as W } from '@/seed/safety';
import { command, useView } from '@/store/twin';
import { useState } from 'react';
import { AlarmList } from '../../components/Alarms';
import { Bar, Grid, Section, Seg } from '../../components/basic';
import { Diagram, Flow } from '../../components/Diagram';
import { FaultPanel, LoopPanel, PointTable } from '../../components/Points';
import { Facts } from '../../components/Ships';
import { Tile } from '../../components/Terminal';
import { TrendChart } from '../../components/TrendChart';
import { fmt } from '../../format';

type V = DrainsState & { error: number; tide: number; rain: number };
const cm = (m: number) => `${fmt(m * 100)} cm`;
export function DrainTab() {
  const v = useView<V>('drains')!, [k, setK] = useState(0), d = v.list[k]!, q = DRAINS[k]!, s = v.sum;
  return <Grid>
    <Section id="cut" title={t('wt.drains')} span={8} hint={t('wt.drainsHint')}><Seg label={t('wt.area')} value={d.id as string} onChange={(x) => setK(v.list.findIndex((o) => o.id === x))} options={v.list.map((o) => ({ v: o.id as string, text: `${o.stand >= 0.02 ? '▲ ' : ''}${assetName(o.id)}` }))} /><Cut d={d} low={q.low} tide={v.tide} rain={v.rain} />
      <div className="mt-2 grid gap-3 sm:grid-cols-2"><div className="flex items-center gap-2"><span className="mr-auto">{t('wt.gate')}</span><Seg label={t('wt.gate')} value={d.mode} options={(['auto', 'open', 'shut'] as const).map((m) => ({ v: m, text: t('wt.' + m) }))} onChange={(m) => void command(d.id, 'drains.gate', m)} /></div><div className="flex items-center gap-2"><span className="mr-auto">{t('wt.pump')}</span><Seg label={t('wt.pump')} value={d.pump} options={(['auto', 'on', 'off'] as const).map((m) => ({ v: m, text: t('wt.' + m) }))} onChange={(m) => void command(d.id, 'drains.pump', m)} /></div></div><p className="mt-2 text-sm text-mute">{t('wt.sockets')}</p></Section>
    <Section id="areas" title={t('wt.area')} span={4}><ul className="divide-y divide-line">{v.list.map((o) => <li key={o.id} className="py-2"><div className="num flex justify-between gap-2"><span>{assetName(o.id)}</span><b className={o.stand >= R.socket ? 'text-crit' : ''}>{o.stand > 0.001 ? cm(o.stand) : t('wt.dry')}</b></div><Bar f={(o.level - R.sill) / (4.8 - R.sill)} /><p className="num text-sm text-mute">{t('wt.gate')} {fmt(o.gate * 100)} %, {t('wt.pump').toLowerCase()} {t(o.run ? 'wt.runs' : 'wt.stands')}, {fmt(o.out * 3600)} m³/h</p></li>)}</ul></Section>
    <Section id="first" title={t('wt.first')} span={7} hint={t('wt.firstHint')}><Separator v={v} /></Section>
    <Section id="balance" title={t('wt.balance')} span={5} hint={t('wt.balanceHint')}><Facts rows={[[t('wt.bStart'), `${fmt(s.start)} m³`], [t('wt.bRain'), `+ ${fmt(s.rain)} m³`], [t('wt.bSea'), `+ ${fmt(s.sea)} m³`], [t('wt.bOut'), `− ${fmt(s.out)} m³`], [t('wt.bPump'), `− ${fmt(s.pump)} m³`], [t('wt.bTreat'), `− ${fmt(s.treated)} m³`], [t('wt.bIn'), `= ${fmt(v.list.reduce((a, o) => a + o.v + o.first, 0))} m³`], [t('fr.error'), `${fmt(Math.abs(v.error) < 0.005 ? 0 : v.error, 2)} m³`, 'text-ok']]} /></Section>
    <Section id="alarms" title={t('wt.alarms')} span={6}><AlarmList system="drains" /></Section><Section id="faults" title={t('wt.faults')} span={12}><FaultPanel system="drains" only={(f) => f !== 'blower.out'} /></Section>
    <Section id="trend" title={t('wt.trendDrain')} span={12}><TrendChart ids={['ENV.TIDE', `${d.id}.LEVEL`, `${d.id}.STAND`, 'ENV.RAIN', 'DRN.OUT']} hours={12} height={110} /></Section>
    <Section id="points" title={t('wt.points')} span={12}><PointTable ids={[...DRAINS.flatMap((o) => ['LEVEL', 'STAND', 'GATE', 'PUMP'].map((x) => `${o.id}.${x}`)), 'DRN.OUT', 'DRN.OIL', 'DRN.FIRST', 'DRN.ERR']} /></Section>
  </Grid>;
}
function Cut({ d, low, tide, rain }: { d: DrainsState['list'][number]; low: number; tide: number; rain: number }) {
  const y = (z: number) => 230 - z * 34, wet = Math.min(d.level, low), flow = d.out > 0.01 && !d.run, back = d.sea > 0.01, stand = Math.min(0.9, d.stand * 2);
  return <Diagram w={760} h={270} label={t('wt.drains')} minWidth={560}>
    <rect x="520" y={y(tide)} width="240" height={270 - y(tide)} fill="var(--water)" /><path d={`M520 ${y(tide)}H760`} stroke="var(--pipe)" strokeWidth="2.5" /><path d={`M0 ${y(low)}H150V${y(0.6)}H240V${y(low)}H520V270H0Z`} fill="var(--c8)" opacity=".55" /><path d={`M500 ${y(5)}H524V270H500Z`} fill="var(--mute)" />
    {stand > 0.01 && <rect x="0" y={y(low) - stand * 34} width="500" height={stand * 34} fill="var(--pipe)" opacity=".6" />}<rect x="151" y={y(wet)} width="88" height={y(0.6) - y(wet)} fill="var(--pipe)" opacity=".7" /><path d={`M150 ${y(low)}V${y(0.6)}H240V${y(low)}`} fill="none" stroke="var(--ink)" strokeWidth="2.5" />
    {[10, 62, 262, 314].map((x, i) => <rect key={x} x={x} y={y(low) - 26 - (i % 2) * 24} width="46" height={24 + (i % 2) * 24} fill="var(--c2)" opacity=".85" />)}{rain > 0.2 && Array.from({ length: 22 }, (_, i) => <path key={i} d={`M${20 + i * 23} ${8 + (i % 4) * 9}l-5 16`} stroke="var(--pipe)" strokeWidth="2" />)}
    <Flow d={`M240 ${y(1.0)}H470`} on={flow || back} rate={(d.out + d.sea) / 0.4} width={16} tone={back ? 'warn' : 'pipe'} /><Flow d={`M490 ${y(1.0)}H560`} on={flow || back} rate={(d.out + d.sea) / 0.4} width={16} tone={back ? 'warn' : 'pipe'} />
    <path d={`M480 ${y(1.0) - 20}V${y(1.0) + 20}`} stroke="var(--line)" strokeWidth="3" /><rect x="474" y={y(1.0) - 16 - d.gate * 34} width="12" height="32" fill={d.gate > 0.5 ? 'var(--ok)' : 'var(--c2)'} stroke="var(--ink)" /><text x="480" y={y(1.0) + 42} textAnchor="middle" fontSize="13" fill="var(--ink)" stroke="var(--panel)" strokeWidth="3" paintOrder="stroke">{t('wt.gate')} {fmt(d.gate * 100)} %</text>
    <Flow d={`M260 ${y(1.0)}V${y(2.9)}H600V${y(2.2)}`} on={d.run} rate={1} width={6} /><circle cx="260" cy={y(2.2)} r="19" fill="var(--panel)" stroke={d.run ? 'var(--ok)' : 'var(--dead)'} strokeWidth="3" /><path d={`M250 ${y(2.2) + 7}L260 ${y(2.2) - 12}L270 ${y(2.2) + 7}Z`} fill={d.run ? 'var(--ok)' : 'none'} stroke="var(--ok)" /><text x="288" y={y(2.2) + 5} fontSize="13" fill="var(--ink)" stroke="var(--panel)" strokeWidth="3" paintOrder="stroke">{t('wt.pump')}: {t(d.run ? 'wt.runs' : 'wt.stands')}</text>
    <text x="195" y={y(wet) - 7} textAnchor="middle" fontSize="14" fontWeight="600" className="num" fill="var(--ink)" stroke="var(--panel)" strokeWidth="4" paintOrder="stroke">{fmt(d.level, 2)} m</text><text x="640" y={y(tide) - 9} textAnchor="middle" fontSize="14" fontWeight="600" className="num" fill="var(--ink)">{t('wt.sea')} {fmt(tide, 2)} m</text><text x="490" y={y(low) - 8 - stand * 34} textAnchor="end" fontSize="13" className="num" fill="var(--ink)" stroke="var(--panel)" strokeWidth="3" paintOrder="stroke">{d.stand > 0.001 ? `${t('wt.standing')}: ${cm(d.stand)}` : `${t('wt.ground')} ${fmt(low, 2)} m`}</text>
    <text x="195" y="256" textAnchor="middle" fontSize="13" fill="var(--ink)" stroke="var(--panel)" strokeWidth="3" paintOrder="stroke">{t('wt.pit')}</text>
  </Diagram>;
}
function Separator({ v }: { v: V }) {
  const held = v.list.reduce((a, o) => a + o.first, 0), max = R.first * v.list.length, on = !v.oilHeld && held > 0.5 && v.rain < 1;
  return <><Diagram w={620} h={190} label={t('wt.first')} minWidth={480}><rect x="20" y="40" width="130" height="110" fill="var(--sunk)" stroke="var(--ink)" strokeWidth="2" /><rect x="22" y={148 - (held / max) * 106} width="126" height={(held / max) * 106} fill="var(--c8)" opacity=".7" /><text x="85" y="28" textAnchor="middle" fontSize="14" fill="var(--mute)">{t('wt.held')}</text><text x="85" y="100" textAnchor="middle" fontSize="15" fontWeight="600" className="num" fill="var(--ink)">{fmt(held)} m³</text>
    <Flow d="M150 110H220" on={on} rate={0.6} /><rect x="220" y="50" width="200" height="100" fill="var(--water)" stroke={v.oilHeld ? 'var(--crit)' : 'var(--ink)'} strokeWidth="2.5" /><rect x="222" y="52" width="150" height={v.oilHeld ? 26 : 8} fill="#3a2a22" /><path d="M280 50V118M372 50V124" stroke="var(--ink)" strokeWidth="2.5" /><text x="320" y="38" textAnchor="middle" fontSize="14" fill="var(--mute)">{assetName('SEP')}</text><Flow d="M420 120H600" on={on} rate={0.6} tone={v.oilHeld ? 'crit' : 'pipe'} /><text x="510" y="98" textAnchor="middle" fontSize="15" fontWeight="600" className="num" fill={v.oil > R.limit ? 'var(--crit)' : 'var(--ink)'}>{fmt(v.oil, 1)} mg/l</text><text x="510" y="146" textAnchor="middle" fontSize="13" fill="var(--mute)">{t('wt.limit')}</text></Diagram>{v.oilHeld && <p className="mt-2 text-crit">{t('wt.stopped')}</p>}</>;
}
export function SewageTab() {
  const v = useView<V>('drains')!, s = v.sew, clean = s.nh4 < 5 && s.v > 60;
  return <Grid>
    <Section id="stp" title={t('wt.stp')} span={8} hint={t('wt.stpHint')}><Diagram w={760} h={250} label={t('wt.stp')} minWidth={560}>
      <Flow d="M10 100H70" on rate={0.4} /><text x="10" y="82" fontSize="13" fill="var(--mute)">{t('wt.from')}</text>
      <rect x="70" y="106" width="230" height="104" fill="var(--sunk)" stroke="var(--ink)" strokeWidth="2" /><rect x="72" y={208 - Math.min(1, s.v / W.tank) * 100} width="226" height={Math.min(1, s.v / W.tank) * 100} fill="var(--c8)" opacity=".6" />{s.air > 2 && Array.from({ length: Math.round(s.air / 5) }, (_, i) => <circle key={i} cx={84 + ((i * 47) % 206)} cy={200 - ((i * 29) % Math.max(12, (s.v / W.tank) * 90))} r="4" fill="var(--panel)" opacity=".8" />)}<text x="185" y="232" textAnchor="middle" fontSize="13" fill="var(--ink)">{t('wt.tank')}, {fmt(s.v)} m³</text><text x="185" y="150" textAnchor="middle" fontSize="16" fontWeight="600" className="num" fill={s.o2 < 1 ? 'var(--crit)' : 'var(--ink)'} stroke="var(--panel)" strokeWidth="4" paintOrder="stroke">{fmt(s.o2, 1)} mg/l O₂</text>
      <circle cx="185" cy="40" r="22" fill="var(--panel)" stroke={s.air > 2 ? 'var(--ok)' : 'var(--crit)'} strokeWidth="3" /><path d="M185 24V56M169 40H201" stroke="var(--ink)" strokeWidth="3" /><text x="216" y="38" fontSize="13" fill="var(--ink)">{t('wt.blower')}</text><text x="216" y="55" fontSize="13" className="num" fill="var(--mute)">{fmt(s.air)} %</text><Flow d="M185 62V106" on={s.air > 2} rate={s.air / 60} tone="ok" width={5} />
      <Flow d="M300 140H360" on={clean} rate={0.5} /><path d="M360 110H470L440 206H390Z" fill="var(--water)" stroke="var(--ink)" strokeWidth="2" /><path d="M383 184H447L440 206H390Z" fill="var(--c8)" opacity=".7" /><text x="415" y="232" textAnchor="middle" fontSize="13" fill="var(--ink)">{t('wt.settle')}</text><text x="415" y="98" textAnchor="middle" fontSize="14" fontWeight="600" className="num" fill={s.nh4 > 5 ? 'var(--crit)' : 'var(--ink)'}>NH₄ {fmt(s.nh4, 1)} mg/l</text>
      <Flow d="M470 130H560" on={clean} rate={0.5} /><rect x="560" y="96" width="110" height="114" fill="var(--sunk)" stroke="var(--ink)" strokeWidth="2" /><rect x="562" y={208 - (s.reuse / W.reuse) * 110} width="106" height={(s.reuse / W.reuse) * 110} fill="var(--pipe)" opacity=".6" /><text x="615" y="232" textAnchor="middle" fontSize="13" fill="var(--ink)">{t('wt.reuse')}, {fmt(s.reuse)} m³</text><Flow d="M670 160H750" on={s.reuse > 5} rate={0.3} width={5} /><text x="752" y="142" textAnchor="end" fontSize="13" fill="var(--mute)">{t('wt.use')}</text>
    </Diagram>{!clean && <p className="mt-2 text-crit">{t('wt.heldBack')}</p>}</Section>
    <Section id="loop" title={t('wt.loop')} span={4}><LoopPanel id="STP.DO" /><div className="mt-3 grid grid-cols-2 gap-2"><Tile k={t('wt.treated')} v={`${fmt(s.sum.clean)} m³`} /><Tile k={t('wt.saved')} v={`${fmt(s.sum.reuse)} m³`} /></div></Section>
    <Section id="alarms" title={t('wt.alarms')} span={6}><AlarmList system="drains" /></Section><Section id="faults" title={t('wt.faults')} span={6}><FaultPanel system="drains" only={(f) => f === 'blower.out'} /></Section>
    <Section id="trend" title={t('wt.trendStp')} span={12}><TrendChart ids={['STP.O2', 'STP.AIR', 'STP.NH4', 'STP.LEVEL']} hours={12} height={110} /></Section>
    <Section id="points" title={t('wt.points')} span={12}><PointTable ids={['STP.O2', 'STP.AIR', 'STP.NH4', 'STP.LEVEL', 'STP.REUSE']} /></Section>
  </Grid>;
}
