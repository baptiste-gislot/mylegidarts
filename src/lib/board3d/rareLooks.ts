import type { Rare } from '@/lib/dartSkins'
import type { Art } from './easel'
import { PRESTIGE_ART } from './prestigeArt'
import { ROCKY_ART } from './rockyArt'
import { SAGA_ART } from './sagaArt'
import { STAR_WARS_ART } from './starWarsArt'
import { WINK_ART } from './winkArt'

/** Ce qui est gravé dans le fût. */
export type Grip = 'anneaux' | 'molete' | 'spirale' | 'ecailles' | 'fibre' | 'lisse'

export interface RareLook {
  barrel: string
  grip: Grip
  /** Les bagues du fût et le liseré des ailettes. */
  trim: string
  shaft: string
  /** L'épaisseur du vernis sur les ailettes. */
  varnish: number
  /** Des reflets qui changent de couleur avec l'angle. */
  iridescent?: boolean
  /** Un métal poli, qui renvoie davantage la salle. */
  gleaming?: boolean
  /** Une matière translucide, qui luit. */
  misty?: boolean
}

const look = (
  barrel: string,
  grip: Grip,
  trim: string,
  shaft: string,
  varnish: number,
  extra: Pick<RareLook, 'iridescent' | 'gleaming' | 'misty'> = {},
): RareLook => ({ barrel, grip, trim, shaft, varnish, ...extra })

export const RARE_LOOKS: Record<Rare, RareLook> = {
  or: look('#f2b632', 'molete', '#fff0b8', '#8a5a0c', 0.3, { gleaming: true }),
  flammes: look('#23252e', 'spirale', '#ff7a2b', '#7d1410', 0.9),
  damier: look('#2a2d37', 'molete', '#eef1f8', '#e9ecf4', 0.7),
  carbone: look('#33373f', 'fibre', '#e3342b', '#101216', 1),
  trefle: look('#d9a93c', 'molete', '#f6d068', '#0b5a30', 1),
  glacier: look('#cfe9f7', 'spirale', '#ffffff', '#5fb4e2', 1),
  dragon: look('#1f8a6a', 'ecailles', '#f0c04e', '#0a3d30', 0.8),
  comete: look('#4a62b8', 'spirale', '#dff1ff', '#131f6b', 0.9),
  fauve: look('#c98a2c', 'molete', '#2a1408', '#3b1d0a', 0.25),
  hologramme: look('#dfe3f2', 'lisse', '#ffffff', '#c7b5ff', 1, {
    iridescent: true,
    gleaming: true,
  }),
  couronne: look('#e8b440', 'molete', '#ffe28a', '#4c1278', 0.05),
  champion: look('#f0bd48', 'spirale', '#ffe7a0', '#12246e', 0.8),
  spectre: look('#cfe6f7', 'lisse', '#eaf7ff', '#86b8e8', 0.05, { misty: true }),
  croissant: look('#c8794a', 'spirale', '#ffcf7d', '#7d3d0c', 0.45),
  galaxie: look('#4b3a96', 'lisse', '#ffe2a0', '#2a1670', 1),
  miroir: look('#eef3fa', 'lisse', '#ffffff', '#c3ccda', 0.05, { gleaming: true }),
  manuscrit: look('#8a6236', 'anneaux', '#c8202f', '#3a2550', 0.05),
  question: look('#1e8f95', 'anneaux', '#ff8a4d', '#fff3d8', 0.5),
  reclamation: look('#b9c0cf', 'anneaux', '#2b4fb5', '#d3202a', 0.1),
  trex: look('#5f8f2c', 'ecailles', '#ffc02e', '#1d3a12', 0.35),
  colosse: look('#787d88', 'anneaux', '#aeb4c0', '#2c2f36', 0.05),
  couture: look('#eeb09b', 'lisse', '#f7c6b3', '#17151a', 0.05),
  vibreur: look('#30333b', 'molete', '#f1f3f8', '#e3231f', 0.35),
  babyfoot: look('#dbe0e9', 'lisse', '#eef1f6', '#14131a', 0.2),
  touchdown: look('#8e4a24', 'molete', '#fbf6ea', '#4a210e', 0.15),
  usa: look('#30457f', 'molete', '#f6f8ff', '#b3172e', 0.35),
  aspiration: look('#c9ced8', 'spirale', '#e2202b', '#17181d', 0.1),
  ticket: look('#0f8f80', 'anneaux', '#f4dc9a', '#3a2c18', 0.1),
  tentacules: look('#7b3fc0', 'ecailles', '#ffb3e4', '#1f0b42', 1),
  costume: look('#1f2c5c', 'lisse', '#f4c84f', '#a3162c', 0.1),
  dossard: look('#ff7a2b', 'molete', '#f6ff5a', '#16181f', 0.3),
  atreides: look('#5c6f64', 'anneaux', '#d9a658', '#12261f', 0.4),
  fremen: look('#b8743a', 'ecailles', '#ffdb9c', '#1d62b8', 0.15),
  muaddib: look('#1c1a20', 'spirale', '#f0be54', '#0d0b10', 0.5),
  gryffondor: look('#e0a832', 'molete', '#ffdf8a', '#6d0a14', 0.05),
  serpentard: look('#c3ccd6', 'ecailles', '#eef4fa', '#063320', 0.05),
  serdaigle: look('#b87a3e', 'spirale', '#f0c08a', '#0c1c50', 0.05),
  poufsouffle: look('#2a2522', 'molete', '#ffcf3c', '#d18c0a', 0.05),
  jedi: look('#b9c0cb', 'anneaux', '#dfe6f0', '#3f9dff', 0.05),
  sith: look('#1d1f26', 'anneaux', '#e0242e', '#e0242e', 0.5),
  mandalorien: look('#a3adba', 'lisse', '#eef3fa', '#4d3a2c', 0.05),
  droide: look('#e3e8f0', 'lisse', '#2f6be0', '#f1f4f8', 0.4),
  etalon: look('#1d1b21', 'molete', '#f0bf4a', '#131217', 0.25),
  gants: look('#c41e2a', 'molete', '#f7f3ea', '#18224a', 0.4),
  tigre: look('#e8842a', 'spirale', '#241008', '#160c08', 0.1),
  diamant: look('#eefaff', 'ecailles', '#ffffff', '#9fdcf5', 1, {
    iridescent: true,
    gleaming: true,
  }),
}

export const RARE_ART: Record<Rare, Art> = {
  ...PRESTIGE_ART,
  ...WINK_ART,
  ...SAGA_ART,
  ...STAR_WARS_ART,
  ...ROCKY_ART,
}
