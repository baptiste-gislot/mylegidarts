import type { BoardId } from '@/lib/rewards'

/** Le dessin en creux de la matière, sous la couleur. */
export type Grain = 'sisal' | 'brosse' | 'roche' | 'guilloche'
/** La frise de la couronne, autour des numéros. */
export type Frieze =
  | 'filigrane'
  | 'fissures'
  | 'minutes'
  | 'cristaux'
  | 'rivets'
  | 'grecque'
  | 'neon'
  | 'lauriers'
  | 'etoiles'
  | 'dunes'
  | 'ogives'
  | 'panneaux'
  | 'cordes'

export interface FaceLook {
  /** Les simples, en alternance. */
  dark: string
  light: string
  /** Les triples et les doubles, en alternance ; le centre prend les deux. */
  hot: string
  cold: string
  crown: string
  numbers: string
  wire: string
  /** Un fil qui éclaire de lui-même. */
  wireGlow?: string
  side: string
  /** Le segment visé s'allume dans cette couleur. */
  aim: string
  rough: number
  metal: number
  grain: Grain
  frieze?: { kind: Frieze; color: string }
}

export const STUDIO_FACE: FaceLook = {
  dark: '#14161d',
  light: '#ecdfbd',
  hot: '#d92b33',
  cold: '#148a4b',
  crown: '#0c0d12',
  numbers: '#ffffff',
  wire: '#c9ced8',
  side: '#17181d',
  aim: '#ffd23f',
  rough: 0.92,
  metal: 0,
  grain: 'sisal',
}

/**
 * Les cibles à gagner. Zones et numéros gardent leur place et leur taille : seules
 * les matières changent, et deux zones voisines restent toujours franches.
 */
export const FACE_LOOKS: Record<BoardId, FaceLook> = {
  laiton: {
    dark: '#2b2019',
    light: '#d8b068',
    hot: '#a5361f',
    cold: '#2c6a57',
    crown: '#1c130c',
    numbers: '#ffdf9c',
    wire: '#ffe2a0',
    side: '#6d4a1c',
    aim: '#fff6d8',
    rough: 0.44,
    metal: 0.5,
    grain: 'guilloche',
    frieze: { kind: 'filigrane', color: '#d9a94f' },
  },
  volcan: {
    dark: '#1b1416',
    light: '#b7a196',
    hot: '#ff4316',
    cold: '#ffa51f',
    crown: '#120c0e',
    numbers: '#ffd9ae',
    wire: '#ff8a3a',
    wireGlow: '#b8340a',
    side: '#2a1512',
    aim: '#fff3b0',
    rough: 0.86,
    metal: 0.05,
    grain: 'roche',
    frieze: { kind: 'fissures', color: '#ff6a21' },
  },
  horlogerie: {
    dark: '#17294f',
    light: '#e6eaf0',
    hot: '#b21f3a',
    cold: '#3c7fc4',
    crown: '#0e1629',
    numbers: '#f2f5fa',
    wire: '#f4f7fb',
    side: '#8b93a3',
    aim: '#ffd23f',
    rough: 0.4,
    metal: 0.4,
    grain: 'guilloche',
    frieze: { kind: 'minutes', color: '#dfe6f2' },
  },
  montagne: {
    dark: '#24415f',
    light: '#f1f6fb',
    hot: '#dc4a3c',
    cold: '#2b957f',
    crown: '#13243a',
    numbers: '#f3f9ff',
    wire: '#e3f1fb',
    side: '#5b7896',
    aim: '#ffcf4a',
    rough: 0.7,
    metal: 0.05,
    grain: 'roche',
    frieze: { kind: 'cristaux', color: '#a9d8f2' },
  },
  pub: {
    dark: '#1d1611',
    light: '#e8cf97',
    hot: '#a92a22',
    cold: '#1f6a3d',
    crown: '#3a2113',
    numbers: '#ffe9bd',
    wire: '#d9bd86',
    side: '#4a2a17',
    aim: '#ffe27a',
    rough: 0.88,
    metal: 0,
    grain: 'sisal',
    frieze: { kind: 'rivets', color: '#d5a253' },
  },
  arene: {
    dark: '#4a2c1c',
    light: '#e6c590',
    hot: '#b3241f',
    cold: '#2f7463',
    crown: '#2a1810',
    numbers: '#ffe7b8',
    wire: '#e9bd6b',
    side: '#6e4526',
    aim: '#fff1a6',
    rough: 0.66,
    metal: 0.22,
    grain: 'roche',
    frieze: { kind: 'grecque', color: '#cf9a45' },
  },
  arcade: {
    dark: '#150b38',
    light: '#6a57d6',
    hot: '#ff2f9e',
    cold: '#12d5ea',
    crown: '#0b0624',
    numbers: '#e9fbff',
    wire: '#8af6ff',
    wireGlow: '#12a5c4',
    side: '#2a1670',
    aim: '#f7ff5c',
    rough: 0.5,
    metal: 0.1,
    grain: 'brosse',
    frieze: { kind: 'neon', color: '#ff4fb4' },
  },
  finale: {
    dark: '#0f2468',
    light: '#f1cf78',
    hot: '#d3262f',
    cold: '#1b8fe0',
    crown: '#0a1746',
    numbers: '#ffe9ae',
    wire: '#ffdf8a',
    side: '#b98a2c',
    aim: '#ffffff',
    rough: 0.42,
    metal: 0.42,
    grain: 'brosse',
    frieze: { kind: 'lauriers', color: '#f2c14b' },
  },
  espace: {
    dark: '#120f33',
    light: '#a79fe6',
    hot: '#ff4f78',
    cold: '#2fd3bf',
    crown: '#080718',
    numbers: '#f0ecff',
    wire: '#cfd6ff',
    wireGlow: '#3a3aa8',
    side: '#231d5a',
    aim: '#fff0a0',
    rough: 0.5,
    metal: 0.2,
    grain: 'brosse',
    frieze: { kind: 'etoiles', color: '#c9c2ff' },
  },
  arrakis: {
    dark: '#3a2215',
    light: '#e8c088',
    hot: '#cf4318',
    cold: '#1b78b4',
    crown: '#21130a',
    numbers: '#ffe6b8',
    wire: '#f2c987',
    side: '#7a4c28',
    aim: '#fff2b4',
    rough: 0.8,
    metal: 0.08,
    grain: 'roche',
    frieze: { kind: 'dunes', color: '#d08a42' },
  },
  poudlard: {
    dark: '#1f1a2e',
    light: '#e4d0a2',
    hot: '#9c1f2c',
    cold: '#1f7350',
    crown: '#17121e',
    numbers: '#ffe7b0',
    wire: '#dcb866',
    side: '#4b3a28',
    aim: '#ffe27a',
    rough: 0.8,
    metal: 0.08,
    grain: 'sisal',
    frieze: { kind: 'ogives', color: '#c99b4a' },
  },
  etoile: {
    dark: '#1a1e27',
    light: '#c6cedb',
    hot: '#e0323a',
    cold: '#2b7de8',
    crown: '#0c0f16',
    numbers: '#f2f6ff',
    wire: '#e2e9f4',
    side: '#4a5260',
    aim: '#ffe14a',
    rough: 0.45,
    metal: 0.32,
    grain: 'brosse',
    frieze: { kind: 'panneaux', color: '#7d899c' },
  },
  ring: {
    dark: '#141c38',
    light: '#f1eadc',
    hot: '#d0222e',
    cold: '#2c66d8',
    crown: '#0e1430',
    numbers: '#ffffff',
    wire: '#f0d48a',
    side: '#7a1a20',
    aim: '#ffd23f',
    rough: 0.88,
    metal: 0,
    grain: 'sisal',
    frieze: { kind: 'cordes', color: '#e6bd55' },
  },
}
