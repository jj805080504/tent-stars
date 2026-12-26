/** GenRank.com 공식 짧은 경로. /entities/ 나 /categories/ 는 쓰지 않는다. */
export const genrankCategoryUrl = (key = "places-campsites") =>
  `https://www.genrank.com/ko-kr/c/${encodeURIComponent(key)}`;
export const genrankEntityUrl = (slug: string) => `https://www.genrank.com/ko-kr/e/${encodeURIComponent(slug)}`;
export const genrankQuestionUrl = (slug: string) => `https://www.genrank.com/ko-kr/q/${encodeURIComponent(slug)}`;
