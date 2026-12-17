export async function photos(prompt, signal) {
  const query =
    prompt
      .replace(
        /(?:사진|이미지)(?:을|를)?\s*(?:찾|검색|보여).*$|^.*?(?:photos|images|pictures) (?:of )?|^tìm ảnh /i,
        '',
      )
      .trim() || prompt
  const params = new URLSearchParams({
    action: 'query',
    format: 'json',
    generator: 'search',
    gsrsearch: query.slice(0, 200) + ' filetype:bitmap',
    gsrnamespace: 6,
    gsrlimit: 10,
    prop: 'imageinfo',
    iiprop: 'url',
    iiurlwidth: 500,
  })
  try {
    const response = await fetch(
      'https://commons.wikimedia.org/w/api.php?' + params,
      {
        signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
        headers: {
          'User-Agent': 'MemeChat/1.0 (https://commons.wikimedia.org/)',
        },
      },
    )
    if (!response.ok) throw Error()
    const data = await response.json()
    if (data.error || !data.query?.pages) throw Error()
    const images = Object.values(data.query?.pages || {})
      .sort((a, b) => a.index - b.index)
      .flatMap((page) => {
        const info = page.imageinfo?.[0]
        return info?.thumburl?.startsWith('https://upload.wikimedia.org/')
          ? [
              {
                src: info.thumburl,
                url: info.descriptionurl,
                title: page.title.slice(5),
              },
            ]
          : []
      })
    if (!images.length) throw Error()
    return Response.json({ images, answer: 'Wikimedia Commons 사진 검색 결과' })
  } catch {
    const res = await fetch(
      'https://api.openverse.org/v1/images/?page_size=8&q=' +
        encodeURIComponent(query.slice(0, 150)),
      { signal },
    )
    if (!res.ok) throw Error()
    const images = (await res.json()).results
      .filter(
        (i) =>
          i.thumbnail?.startsWith('https://api.openverse.org/') &&
          i.foreign_landing_url,
      )
      .map((i) => ({
        src: i.thumbnail,
        fallback: i.url,
        url: i.foreign_landing_url,
        title: [i.title, i.creator, i.license].filter(Boolean).join(' · '),
      }))
    return Response.json({
      images,
      answer: images.length
        ? 'Openverse 사진 검색 결과'
        : '사진을 찾지 못했습니다. 검색어를 바꿔 주세요.',
    })
  }
}
export function sources(data) {
  const urls = new Map()
  for (const item of data.output) {
    for (const part of item.content || [])
      for (const a of part.annotations || []) {
        if (
          a.type !== 'url_citation' ||
          typeof a.url !== 'string' ||
          !URL.canParse(a.url)
        )
          continue
        const url = new URL(a.url)
        if (
          !['http:', 'https:'].includes(url.protocol) ||
          url.username ||
          url.password
        )
          continue
        urls.set(a.url, {
          title:
            typeof a.title === 'string' && a.title.trim()
              ? a.title
              : url.hostname,
          url: a.url,
        })
      }
  }
  return [...urls.values()]
}
