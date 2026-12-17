import { privateAnalysis, marketResearch } from './business.js'
export function intent(q, choice, file) {
  if (choice !== 'auto') return choice
  if (privateAnalysis(q)) return 'auto'
  if (
    !file &&
    /그려\s*줘|(?:이미지|그림|사진|일러스트).{0,16}(?:생성해|만들어)|^(?:draw |(?:generate|create) (?:an? )?(?:image|picture|illustration))|^(?:vẽ |tạo ảnh)/i.test(
      q,
    )
  )
    return 'draw'
  if (
    !file &&
    /(?:사진|이미지).{0,8}(찾|검색|보여)|(?:show|find|search).{0,15}(photos|images|pictures)|(?:tìm|xem) ảnh/i.test(
      q,
    )
  )
    return 'photos'
  if (
    /개념|뜻이|란 무엇|무슨 뜻|정의해|정의가|계산법|공식은|what is (?:a |an )?(?:market share|exchange rate)|là gì/i.test(
      q,
    ) &&
    !/현재|최신|검색|오늘|출처|latest|today/i.test(q)
  )
    return 'auto'
  if (
    /아이디어|슬로건|카피라이팅|예시|브레인스토밍|작성법|brainstorm|ý tưởng|slogan/i.test(
      q,
    ) &&
    !/최신|최근|출처|검색|동향|통계|latest|news|today/i.test(q)
  )
    return 'auto'
  if (marketResearch(q)) return 'web'
  return /뉴스|최신|오늘.{0,10}(?:환율|소식|일정|날씨|기온|시세|주가)|날씨|시세|가격(?:은|이 얼마| 비교| 동향)|검색|논문.{0,8}(?:자료|추천|찾|링크)|여행 정보|호텔 추천|링크|실시간|최근|latest|news|today.s|weather|\bsearch\b|current prices?|hotels? near|recent papers|tin tức|hôm nay|tìm kiếm/i.test(
    q,
  )
    ? 'web'
    : 'auto'
}
