// Exact Valve CS2 radar overview calibration (verified from MurkyYT/cs2-map-icons)
export const MAP_RADARS = {
  de_mirage: { pos_x: -3230, pos_y: 1713, scale: 5.0, zSplit: null },
  de_inferno: { pos_x: -2087, pos_y: 3870, scale: 4.9, zSplit: null },
  de_ancient: { pos_x: -2953, pos_y: 2164, scale: 5.0, zSplit: null },
  de_anubis: { pos_x: -2796, pos_y: 3328, scale: 5.22, zSplit: null },
  de_dust2: { pos_x: -2476, pos_y: 3239, scale: 4.4, zSplit: null },
  de_nuke: { pos_x: -3453, pos_y: 2887, scale: 7.0, zSplit: -495 },
  de_vertigo: { pos_x: -3168, pos_y: 1762, scale: 4.0, zSplit: 11700 },
  de_train: { pos_x: -2308, pos_y: 2078, scale: 4.082077, zSplit: -50 },
  de_overpass: { pos_x: -4831, pos_y: 1781, scale: 5.2, zSplit: null },
}

export function getMapConfig(mapName) {
  const key = String(mapName || 'de_mirage').trim().toLowerCase()
  return MAP_RADARS[key] || MAP_RADARS.de_mirage
}

export function getRadarImageUrl(mapName, lower = false) {
  const key = String(mapName || 'de_mirage').trim().toLowerCase()
  const suffix = lower ? '_lower_radar_psd.png' : '_radar_psd.png'
  return `https://raw.githubusercontent.com/MurkyYT/cs2-map-icons/main/images/radars/${key}${suffix}`
}

export function worldToRadar(x, y, config, canvasSize) {
  const ratio = canvasSize / 1024
  const px = ((Number(x) - config.pos_x) / config.scale) * ratio
  const py = ((config.pos_y - Number(y)) / config.scale) * ratio
  return { x: px, y: py }
}

export function isMultiLevelMap(mapName) {
  const cfg = getMapConfig(mapName)
  return cfg.zSplit !== null
}
