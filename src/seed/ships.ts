/** Generic ship types and a fictional fleet. Lengths in metres, speeds in m/s, masses in tonnes. */
export type ShipKind = 'large' | 'medium' | 'feeder' | 'bulk' | 'tanker' | 'car' | 'general' | 'cruise';
export interface ShipType {
  kind: ShipKind; L: number; B: number; T: number; /** height of the hull side above the waterline when loaded */ free: number; air: number; cb: number;
  windage: number; /** side area above water, m² */ accel: number; brake: number; thruster: number; /** kN */ seaSpeed: number; crew: number; fuelDay: number; /** t a day at sea speed */
}
export const SHIP_TYPES: Record<ShipKind, ShipType> = {
  large: { kind: 'large', L: 366, B: 51, T: 15, free: 14, air: 52, cb: 0.66, windage: 14500, accel: 0.006, brake: 0.008, thruster: 440, seaSpeed: 9.3, crew: 24, fuelDay: 160 },
  medium: { kind: 'medium', L: 295, B: 32.2, T: 13, free: 9, air: 42, cb: 0.64, windage: 8200, accel: 0.007, brake: 0.009, thruster: 260, seaSpeed: 9, crew: 22, fuelDay: 95 },
  feeder: { kind: 'feeder', L: 150, B: 23, T: 8.5, free: 6, air: 30, cb: 0.66, windage: 2700, accel: 0.012, brake: 0.014, thruster: 110, seaSpeed: 8, crew: 16, fuelDay: 28 },
  bulk: { kind: 'bulk', L: 225, B: 32.2, T: 13, free: 7, air: 33, cb: 0.86, windage: 2600, accel: 0.005, brake: 0.007, thruster: 0, seaSpeed: 7, crew: 20, fuelDay: 32 },
  tanker: { kind: 'tanker', L: 183, B: 32.2, T: 12.5, free: 7, air: 32, cb: 0.81, windage: 2300, accel: 0.006, brake: 0.008, thruster: 0, seaSpeed: 7, crew: 22, fuelDay: 27 },
  car: { kind: 'car', L: 200, B: 32.2, T: 9.5, free: 24, air: 38, cb: 0.55, windage: 5900, accel: 0.009, brake: 0.011, thruster: 220, seaSpeed: 9, crew: 22, fuelDay: 42 },
  general: { kind: 'general', L: 140, B: 21, T: 8, free: 5, air: 27, cb: 0.72, windage: 1500, accel: 0.011, brake: 0.013, thruster: 60, seaSpeed: 7, crew: 15, fuelDay: 14 },
  cruise: { kind: 'cruise', L: 300, B: 37, T: 8.5, free: 30, air: 58, cb: 0.68, windage: 11500, accel: 0.011, brake: 0.014, thruster: 900, seaSpeed: 9.5, crew: 1300, fuelDay: 110 },
};
export const displacement = (t: ShipType, T: number) => t.L * t.B * T * t.cb * 1.025;

const NAMES: Record<ShipKind, string[]> = {
  large: ['Aurelan Crest', 'Boreal Meridian', 'Cassoway Star'],
  medium: ['Damsel Ridge', 'Elowen Tide', 'Farrow Sound', 'Galvane Reach', 'Hartwell Bay', 'Isolde Current', 'Jorvane Light', 'Kestral Dawn'],
  feeder: ['Larkmoor', 'Minnow Pass', 'Nerida Coast', 'Osprel Point', 'Pellow Quay', 'Quillon', 'Rosmere', 'Sandrel', 'Tamsin Shore', 'Umbrel Cove', 'Varrick', 'Wendmere'],
  bulk: ['Amberfield', 'Brackenhold', 'Corrindale', 'Dunharrow'], tanker: ['Elmira Stream', 'Fenwick Drop', 'Glasswater', 'Hollin Spirit'], car: ['Ivoran Drive', 'Jessamy Road', 'Kelloway Lane', 'Lorimar Route'],
  general: ['Marrowby', 'Nettlewick', 'Orrinsea', 'Penhallow', 'Quernmoor', 'Rushmere', 'Skerrow', 'Thornsea', 'Ulverdale'], cruise: ['Velmora Dream', 'Wistaria Grace', 'Yarrow Serenade', 'Zephyrine'],
};
export interface Ship { id: string; name: string; kind: ShipKind }
export const FLEET: Ship[] = Object.entries(NAMES).flatMap(([kind, l]) => l.map((name) => ({ name, kind: kind as ShipKind }))).map((s, i) => ({ id: `SHIP-${String(i + 1).padStart(2, '0')}`, ...s }));
export const SHIPS = new Map(FLEET.map((s) => [s.id, s]));
export const TUGS = ['TUG-1', 'TUG-2', 'TUG-3', 'TUG-4'] as const;
export const PILOT_BOATS = ['PILOT-1', 'PILOT-2'] as const;
export const CRAFT = { tug: { L: 30, B: 12, pull: 65, speed: 5.5 }, pilot: { L: 16, B: 5, speed: 10 } };
/** Work at the berth: berth, cranes, moves or tonnes, hours, and draught on arrival and departure as a part of the maximum. */
export const TRADE: Record<ShipKind, { berth: string; perYear: number; cranes: number; work: number; rate: number; /** units an hour with all cranes */ tin: [number, number]; tout: [number, number] }> = {
  large: { berth: 'CT', perYear: 52, cranes: 4, work: 3500, rate: 104, tin: [0.84, 0.97], tout: [0.82, 0.95] }, medium: { berth: 'CT', perYear: 208, cranes: 3, work: 1700, rate: 78, tin: [0.78, 0.95], tout: [0.78, 0.95] }, feeder: { berth: 'CT', perYear: 390, cranes: 2, work: 550, rate: 51, tin: [0.75, 0.96], tout: [0.75, 0.96] },
  bulk: { berth: 'BULK', perYear: 50, cranes: 0, work: 60000, rate: 1450, tin: [0.94, 0.99], tout: [0.5, 0.55] }, tanker: { berth: 'JETTY', perYear: 43, cranes: 0, work: 35000, rate: 1700, tin: [0.92, 0.98], tout: [0.55, 0.6] }, car: { berth: 'MP', perYear: 75, cranes: 0, work: 2000, rate: 160, tin: [0.9, 0.96], tout: [0.86, 0.92] },
  general: { berth: 'MP', perYear: 210, cranes: 0, work: 6500, rate: 330, tin: [0.85, 0.98], tout: [0.6, 0.85] }, cruise: { berth: 'CRUISE', perYear: 90, cranes: 0, work: 10, rate: 1, tin: [0.94, 0.97], tout: [0.94, 0.97] },
};
