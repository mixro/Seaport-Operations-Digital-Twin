/** Invented shipping lines. The fourth letter X never appears in a real owner code, so no number can match a real container. */
export const SHIPPING_LINES = [
  { code: 'MRDX', name: 'Meridian Blue', color: '#2d5f8a' }, { code: 'KOVX', name: 'Kovane', color: '#a8452f' }, { code: 'SULX', name: 'Sulara', color: '#c08f2c' }, { code: 'TERX', name: 'Tern & Reed', color: '#3f7a5a' },
  { code: 'OLVX', name: 'Olvessa', color: '#7a7f86' }, { code: 'PADX', name: 'Padrine', color: '#6d4a78' }, { code: 'NIMX', name: 'Nimbara', color: '#b9b4a6' }, { code: 'GRAX', name: 'Grautal', color: '#46596b' },
] as const;
export const boxNumber = (id: number, line: number) => `${SHIPPING_LINES[line]!.code} ${String(id).padStart(6, '0')}`;
