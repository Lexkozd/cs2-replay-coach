const DICTIONARY = 'ABCDEFGHJKLMNOPQRSTUVWXYZabcdefhijkmnopqrstuvwxyz23456789'
const SHARE_CODE_RE = /^CSGO-[A-Za-z0-9]{5}-[A-Za-z0-9]{5}-[A-Za-z0-9]{5}-[A-Za-z0-9]{5}-[A-Za-z0-9]{5}$/

export function decodeShareCode(code) {
  const cleaned = String(code || '').trim()
  if (!SHARE_CODE_RE.test(cleaned)) {
    throw new Error('Invalid CS2 share code format. Expected CSGO-xxxxx-xxxxx-xxxxx-xxxxx-xxxxx.')
  }

  const chars = cleaned.replace(/^CSGO-/, '').replaceAll('-', '')
  let big = 0n
  const base = BigInt(DICTIONARY.length)
  for (let i = chars.length - 1; i >= 0; i -= 1) {
    const idx = DICTIONARY.indexOf(chars[i])
    if (idx === -1) {
      throw new Error(`Invalid character '${chars[i]}' in CS2 share code.`)
    }
    big = big * base + BigInt(idx)
  }

  const bytes = new Uint8Array(18)
  for (let i = 17; i >= 0; i -= 1) {
    bytes[i] = Number(big & 0xffn)
    big >>= 8n
  }

  const view = new DataView(bytes.buffer)
  const matchId = view.getBigUint64(0, true).toString()
  const outcomeId = view.getBigUint64(8, true).toString()
  const token = view.getUint16(16, true).toString()

  return {
    share_code: cleaned,
    match_id: matchId,
    outcome_id: outcomeId,
    token,
    steam_launch_url: `steam://rungame/730/76561202255233023/+csgo_download_match%20${encodeURIComponent(cleaned)}`,
  }
}
