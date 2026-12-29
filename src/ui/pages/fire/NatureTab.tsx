import type { NatureState } from '@/engine/modules/nature';
import { assetName, t } from '@/i18n';
import { useNum, useView } from '@/store/twin';
import { AlarmList } from '../../components/Alarms';
import { Bar, Grid, Section } from '../../components/basic';
import { PointTable } from '../../components/Points';
import { Tile } from '../../components/Terminal';
import { TrendChart } from '../../components/TrendChart';
import { fmt } from '../../format';

const Line = ({ k, v, unit, max }: { k: string; v: number; unit: string; max: number }) => <div><div className="num flex justify-between"><span>{k}</span><b>{fmt(v)} {unit}</b></div><Bar f={v / max} /><p className="num mt-0.5 text-sm text-mute">{t('fr.limit')}: {max} {unit}</p></div>;
export function NatureTab() {
  const v = useView<NatureState>('nature')!, turb = useNum('DRG.TURB');
  return <Grid>
    <Section id="air" title={t('fr.air_')} span={6} hint={t('fr.airHint')}><div className="space-y-3"><Line k={t('point.no2')} v={v.no2} unit="µg/m³" max={60} /><Line k={t('point.pm10')} v={v.dust} unit="µg/m³" max={80} /><Line k={t('point.noise')} v={v.noise} unit="dB" max={60} /><p className="num text-sm">{t('fr.over')}: NO₂ {fmt(v.over.no2, 1)} h, {t('point.noise').toLowerCase()} {fmt(v.over.noise, 1)} h</p></div></Section>
    <Section id="birds" title={t('fr.birds_')} span={6}><div className="grid grid-cols-2 gap-2"><Tile k={t('point.birds')} v={fmt(v.birds)} /><Tile k={t('fr.nests')} v={fmt(v.nests)} tone={v.nests < 55 ? 'text-crit' : ''} /><Tile k={t('point.seaOxygen')} v={`${fmt(v.oxygen, 1)} mg/l`} tone={v.oxygen < 4.5 ? 'text-crit' : ''} /><Tile k={t('point.turbidity')} v={`${fmt(v.turbid)} NTU`} sub={`${assetName('DRG-1')}: ${fmt(turb)} NTU`} /></div></Section>
    <Section id="ballast" title={t('fr.ballast')} span={6} hint={t('fr.ballastHint')}>{v.ballast.length ? <table className="w-full border-collapse text-sm"><thead><tr><th className="cell">{t('fr.ship')}</th><th className="cell">{t('fr.amount')}</th><th className="cell">{t('fr.state')}</th></tr></thead><tbody>{[...v.ballast].reverse().map((b) => <tr key={b.call}><th scope="row" className="cell font-medium">{assetName(b.ship)}</th><td className="cell num">{fmt(b.m3)} m³</td><td className="cell">{t('fr.way.' + b.way)}</td></tr>)}</tbody></table> : <p className="text-mute">{t('fr.none')}</p>}</Section>
    <Section id="alarms" title={t('fr.alarms')} span={6}><AlarmList system="nature" /></Section>
    <Section id="trend" title={t('fr.air_')} span={12}><TrendChart ids={['AIR.NO2', 'AIR.DUST', 'AIR.NOISE', 'BIRDS', 'SEAW.OXY']} hours={24} height={120} /></Section>
    <Section id="points" title={t('fr.points')} span={12}><PointTable ids={['AIR.NO2', 'AIR.DUST', 'AIR.NOISE', 'SEAW.OXY', 'SEAW.TURB', 'BIRDS']} /></Section>
  </Grid>;
}
