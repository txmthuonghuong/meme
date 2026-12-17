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
  if (marketResearch(q)) return 'web'
  return /뉴스|최신|오늘|날씨|시세|가격|검색|논문|여행|호텔|링크|상품|실시간|최근|latest|news|today|weather|search|prices?|hotels?|papers|tin tức|hôm nay|tìm kiếm/i.test(
    q,
  )
    ? 'web'
    : 'auto'
}
