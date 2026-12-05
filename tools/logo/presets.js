/* Pawtiful logo presets, palettes and fonts. All coordinates are in the
 * logo-reference.png space (1149 × 1369). */
(function (root) {
  'use strict';

  const FONTS = [
    { name: 'Nunito', min: 200, max: 1000 },
    { name: 'Fredoka', min: 300, max: 700 },
    { name: 'Quicksand', min: 300, max: 700 },
    { name: 'Baloo 2', min: 400, max: 800 },
    { name: 'M PLUS Rounded 1c', weights: [100, 300, 400, 500, 700, 800, 900] },
    { name: 'Varela Round', weights: [400] },
    { name: 'Comfortaa', min: 300, max: 700 },
    { name: 'Rubik', min: 300, max: 900 },
    { name: 'DynaPuff', min: 400, max: 700 },
  ];

  // Light colours + matching dark-mode colours (d*).
  const PALETTES = [
    { id: 'forest', name: 'Forest & Cream', bg: '#FAEFDF', mark: '#01542A', word: '#01542A', hardware: '#01542A', accent: '#01542A', badge: '#01542A',
      dBg: '#0F1A14', dMark: '#F5E9D6', dWord: '#F5E9D6', dHardware: '#F5E9D6', dAccent: '#F5E9D6', dBadge: '#1C6A42' },
    { id: 'clay', name: 'Forest & Clay', bg: '#FAEFDF', mark: '#01542A', word: '#01542A', hardware: '#D4683A', accent: '#D4683A', badge: '#01542A',
      dBg: '#0F1A14', dMark: '#F5E9D6', dWord: '#F5E9D6', dHardware: '#EE8A5C', dAccent: '#EE8A5C', dBadge: '#1C6A42' },
    { id: 'sage', name: 'Sage', bg: '#EEF0E5', mark: '#3E6B4F', word: '#2B4A37', hardware: '#3E6B4F', accent: '#3E6B4F', badge: '#3E6B4F',
      dBg: '#161C18', dMark: '#BFD3B6', dWord: '#E5EDDD', dHardware: '#BFD3B6', dAccent: '#BFD3B6', dBadge: '#3E6B4F' },
    { id: 'navy', name: 'Navy & Marigold', bg: '#F6F2EA', mark: '#1E2B4A', word: '#1E2B4A', hardware: '#E3A436', accent: '#E3A436', badge: '#1E2B4A',
      dBg: '#0E1220', dMark: '#F1EADB', dWord: '#F1EADB', dHardware: '#F0B54B', dAccent: '#F0B54B', dBadge: '#2A3B66' },
    { id: 'terracotta', name: 'Terracotta', bg: '#FBF3E8', mark: '#B5532A', word: '#3B2A21', hardware: '#B5532A', accent: '#B5532A', badge: '#B5532A',
      dBg: '#1B1410', dMark: '#F0A07A', dWord: '#F6E7D8', dHardware: '#F0A07A', dAccent: '#F0A07A', dBadge: '#8E3F1E' },
    { id: 'berry', name: 'Berry', bg: '#FFF4F1', mark: '#7A2448', word: '#7A2448', hardware: '#F08A8A', accent: '#F08A8A', badge: '#7A2448',
      dBg: '#1A0F14', dMark: '#FFD6DE', dWord: '#FFD6DE', dHardware: '#F08A8A', dAccent: '#F08A8A', dBadge: '#7A2448' },
    { id: 'ink', name: 'Ink', bg: '#FFFFFF', mark: '#141414', word: '#141414', hardware: '#141414', accent: '#141414', badge: '#141414',
      dBg: '#0B0B0B', dMark: '#FFFFFF', dWord: '#FFFFFF', dHardware: '#FFFFFF', dAccent: '#FFFFFF', dBadge: '#262626' },
  ];
  const paletteColors = (id) => {
    const { id: _i, name: _n, ...colors } = PALETTES.find((p) => p.id === id) || PALETTES[0];
    return colors;
  };

  const ORIGINAL = {
    ...paletteColors('forest'),
    // leash stroke
    leashStyle: 'solid', outlineWeight: 18,
    thickness: 112, pinch: 0.28, pinchPos: 0.35, swell: 0.06, swellPos: 0.5, taperStart: 0.6, taperEnd: 0.49,
    tailRound: 0.6, tailCut: 0, footRound: 0,
    // loop (tilted superellipse)
    loopX: 692, loopY: 416, loopRx: 315, loopRy: 192, loopTilt: -27.5, loopSquare: 2,
    joinAngle: -145, tailAngle: 163,
    // stem
    stemLen: 290, stemLean: 19.7, footTilt: 14, stemTension: 0.35,
    // buckle
    buckleShow: true, buckleStyle: 'hollow', buckleW: 136, buckleH: 80, buckleFrame: 27, buckleRadius: 12, buckleOverlap: 4,
    // clip / hook
    hookStyle: 'snap', hookSize: 46, hookThick: 29, hookEnd: 225, shankLen: 108, hookSwing: -14, hookSide: 'left', swivel: false,
    // paw in the counter
    pawShow: false, pawSize: 170, pawX: 0, pawY: 0, pawRot: 0,
    // badge / container
    badgeShape: 'none', badgePad: 0.16, badgeRadius: 0.24, badgeDX: 0, badgeDY: 0,
    // wordmark
    text: 'pawtiful', font: 'Nunito', weight: 900, wordSize: 228, tracking: 0,
    wordPos: 'below', wordGap: 32, wordDX: -30, wordDY: 0,
    // framing
    padding: 0.08, iconPad: 0.1,
  };

  const PRESETS = [
    {
      id: 'original', name: 'Original', blurb: 'Faithful rebuild of the concept',
      cfg: { ...ORIGINAL },
    },
    {
      id: 'geometric', name: 'Geometric', blurb: 'Circle bowl, straight stem, ring clip',
      cfg: {
        ...ORIGINAL,
        thickness: 116, pinch: 0, swell: 0, taperEnd: 1, tailRound: 1, footRound: 0,
        loopX: 690, loopY: 400, loopRx: 250, loopRy: 250, loopTilt: 0, loopSquare: 2,
        joinAngle: -180, tailAngle: 112,
        stemLen: 430, stemLean: 0, footTilt: 0, stemTension: 0.3,
        buckleStyle: 'solid', buckleW: 156, buckleH: 50, buckleRadius: 25, buckleOverlap: 0,
        hookStyle: 'ring', hookSize: 40, hookThick: 26, shankLen: 34, hookSwing: 0, swivel: false,
        font: 'Quicksand', weight: 700, tracking: -10, wordSize: 220, wordGap: 70, wordDX: 0,
      },
    },
    {
      id: 'monoline', name: 'Monoline', blurb: 'Thin even line, icon-set feel',
      cfg: {
        ...ORIGINAL,
        thickness: 44, pinch: 0, swell: 0, taperEnd: 1, tailRound: 1, footRound: 0,
        loopRx: 300, loopRy: 200, loopTilt: -24, joinAngle: -150, tailAngle: 172,
        stemLen: 330, stemLean: 16, footTilt: 10, stemTension: 0.35,
        buckleStyle: 'hollow', buckleW: 92, buckleH: 70, buckleFrame: 18, buckleRadius: 16, buckleOverlap: 0,
        hookStyle: 'snap', hookSize: 40, hookThick: 20, hookEnd: 230, shankLen: 80, hookSwing: -10, swivel: false,
        font: 'Quicksand', weight: 600, tracking: 10, wordSize: 210, wordGap: 70, wordDX: 0,
      },
    },
    {
      id: 'paw', name: 'Paw Pocket', blurb: 'Rounder loop with a paw in the counter',
      cfg: {
        ...ORIGINAL, ...paletteColors('clay'),
        thickness: 104, pinch: 0.16, swell: 0.05, taperEnd: 0.6,
        loopX: 700, loopY: 400, loopRx: 300, loopRy: 222, loopTilt: -18, joinAngle: -150, tailAngle: 160,
        stemLen: 300, stemLean: 16, footTilt: 12,
        pawShow: true, pawSize: 176, pawX: 18, pawY: 8, pawRot: 8,
        hookSwing: -12,
        font: 'Fredoka', weight: 600, tracking: 0, wordSize: 236, wordDX: -10,
      },
    },
    {
      id: 'badge', name: 'App Badge', blurb: 'Reversed mark in a squircle tile',
      cfg: {
        ...ORIGINAL,
        mark: '#FAEFDF', hardware: '#FAEFDF', accent: '#FAEFDF', badge: '#01542A', word: '#01542A',
        dMark: '#F5E9D6', dHardware: '#F5E9D6', dBadge: '#1C6A42',
        badgeShape: 'squircle', badgePad: 0.17,
        thickness: 118, pinch: 0.2, wordGap: 60, wordDX: 0, wordSize: 210,
      },
    },
  ];

  root.PawPresets = { FONTS, PALETTES, PRESETS, ORIGINAL, paletteColors };
})(typeof window !== 'undefined' ? window : globalThis);
