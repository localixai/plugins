// The two looks. A material is three tones, by which way a face looks, and the line round it. Greys are neutral;
// light and warn are the only colours and mark a moment.

const THEMES = {
  dark: {
    graphite: { top: '#323232', front: '#202020', side: '#171717', edge: '#626260' },
    steel: { top: '#424241', front: '#2e2e2e', side: '#212121', edge: '#8a8a87' },
    silver: { top: '#9a9a98', front: '#70706e', side: '#50504f', edge: '#d0d0cc' },
    paper: { top: '#f2ecdf', front: '#cdc7ba', side: '#9f9a8f', edge: '#fffaf0' },
    floor: { top: '#151515', front: '#101010', side: '#0d0d0d', edge: '#30302f' },
    screen: { top: '#383838', front: '#050505', side: '#2a2a2a', edge: '#8a8a87' },
    glass: { top: '#f4f4f2', front: '#f4f4f2', side: '#f4f4f2', edge: '#dadad6', clear: [0.07, 0.035, 0.05] },
    ink: { bright: '#f4f4f2', text: '#b0b0ad', dim: '#5f5f5c', panel: '#161616', light: '#5ed1f0', warn: '#f29e52', paper: '#f2ecdf', onpaper: '#2a2926', onsilver: '#0d0d0c' },
    light: '#5ed1f0', warn: '#f29e52', spark: '#ffffff', wire: '#5f5f5c', shade: 0.42,
  },
  light: {
    graphite: { top: '#dededc', front: '#c6c6c4', side: '#b0b0ae', edge: '#6e6e6b' },
    steel: { top: '#ececea', front: '#d8d8d6', side: '#c3c3c1', edge: '#7c7c79' },
    silver: { top: '#a3a3a1', front: '#858583', side: '#6b6b69', edge: '#3c3c3a' },
    paper: { top: '#3a3a39', front: '#262625', side: '#171716', edge: '#0b0b0b' },
    floor: { top: '#f3f3f1', front: '#e6e6e4', side: '#dcdcda', edge: '#c8c8c5' },
    screen: { top: '#d2d2d0', front: '#ffffff', side: '#b8b8b6', edge: '#5c5c59' },
    glass: { top: '#5a6468', front: '#5a6468', side: '#5a6468', edge: '#6e6e6b', clear: [0.07, 0.035, 0.06] },
    ink: { bright: '#151514', text: '#6a6a67', dim: '#b4b4b1', panel: '#f4f4f2', light: '#0a93ba', warn: '#d9771c', paper: '#3a3a39', onpaper: '#e9e9e6', onsilver: '#0d0d0c' },
    light: '#0a93ba', warn: '#d9771c', spark: '#0a5f7a', wire: '#a8a8a5', shade: 0.13,
  },
};
let LOOK = THEMES.dark;
