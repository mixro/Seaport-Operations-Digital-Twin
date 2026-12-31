import core from './en/core.json';
import points from './en/points.json';
import alarms from './en/alarms.json';
import events from './en/events.json';
import scene from './en/scene.json';
import marine from './en/marine.json';
import terminal from './en/terminal.json';
import power from './en/power.json';
import bulk from './en/bulk.json';
import liquid from './en/liquid.json';
import cruise from './en/cruise.json';
import safety from './en/safety.json';
import estate from './en/estate.json';
import services from './en/services.json';
import controlT from './en/control.json';
import records from './en/records.json';
import { SHIPS } from '@/seed/ships';
import drive from './en/drive.json';
import install from './en/install.json';
import scenarios from './en/scenarios.json';

export type Vars = Record<string, string | number | undefined>;
type Tree = { [k: string]: string | Tree };
const table = new Map<string, string>();
const flat = (t: Tree, p: string) => { for (const [k, v] of Object.entries(t)) if (typeof v === 'string') table.set(p + k, v); else flat(v, p + k + '.'); };
for (const f of [core, points, alarms, events, scene, marine, terminal, power, bulk, liquid, cruise, services, safety, estate, controlT, records, drive, scenarios, install]) flat(f as Tree, '');
for (const b of ['CT', 'BULK', 'MP', 'CRUISE', 'JETTY']) for (const k of ['name', 'meaning', 'check']) table.set(`alarms.MOOR-${b}-H.${k}`, table.get(`alarms.MOOR.${k}`)!);

for (let n = 1; n <= 6; n++) for (const a of ['TRIP', 'STUCK']) for (const k of ['name', 'meaning', 'check']) table.set(`alarms.STS-${n}-${a}.${k}`, table.get(`alarms.STS-${a}.${k}`)!.replace('{n}', String(n)));

const copy = (from: string, to: string, n: string) => { for (const k of ['name', 'meaning', 'check']) table.set(`alarms.${to}.${k}`, table.get(`alarms.${from}.${k}`)!.replace('{n}', n)); };
for (const n of ['1', '2']) copy('TX-OVER', `TX-${n}-OVER`, n);
for (let n = 1; n <= 6; n++) copy('SS-DEAD', `SS-${n}-DEAD`, String(n));
for (const n of ['1', '2', '3']) { copy('BELT-TRIP', `BELT-${n}-TRIP`, n); copy('BELT-HOT', `BELT-${n}-HOT`, n); }
for (const n of ['1', '2']) { copy('UNL-OUT', `UNL-${n}-OUT`, n); copy('MHC-OUT', `MHC-${n}-OUT`, n); }
for (let n = 1; n <= 12; n++) copy('TK-H', `TK-${n}-H`, String(n));
for (const z of ['TANK', 'JETTY', 'STORE', 'SHIP', 'DG', 'WARE', 'CARS', 'CRUISE', 'POC', 'SSM']) { copy('Z-ALM', `Z-${z}-ALM`, table.get(`asset.Z-${z}`)!); copy('Z-BAD', `Z-${z}-BAD`, table.get(`asset.Z-${z}`)!); }
for (let n = 1; n <= 6; n++) copy('DR-FLOOD', `DR-${n}-FLOOD`, table.get(`asset.DR-${n}`)!);
for (const id of ['TOS', 'PCS', 'MSW', 'GATEIT', 'VTSS', 'SCADA', 'CRNPLC', 'CNVPLC', 'POS', 'RFM', 'VHF', 'WIFI', '5G', 'NTP', 'BKP']) copy('IT-SYS', `IT-${id}`, table.get(`asset.${id}`)!);
for (const id of ['NET-A', 'NET-B']) copy('IT-NET', `IT-${id}`, table.get(`asset.${id}`)!);
copy('SP-STOP', 'SP-C-STOP', 'container berth'); copy('SP-STOP', 'SP-P-STOP', 'cruise berth');

/** Adds the texts of a part that is loaded later. */
export const add = (...l: object[]) => { for (const f of l) flat(f as Tree, ''); };
export const has = (key: string) => table.has(key);
export function t(key: string, vars?: Vars): string {
  const s = table.get(key);
  if (s === undefined) return key;
  return vars ? s.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? `{${k}}`)) : s;
}
/** "STS-3" becomes "STS crane 3" through the text asset.STS. */
export function assetName(id: string): string {
  const ship = SHIPS.get(id); if (ship) return ship.name;
  if (has('asset.' + id)) return t('asset.' + id);
  const m = /^(.*?)-?(\d+)$/.exec(id);
  if (m && has('asset.' + m[1])) return t('asset.' + m[1], { n: m[2] });
  const k = /^([A-Z]+)-(.+)$/.exec(id);
  if (k && has('asset.' + k[1])) return t('asset.' + k[1], { n: k[2] });
  return id;
}
